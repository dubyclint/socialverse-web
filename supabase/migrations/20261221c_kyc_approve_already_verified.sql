-- An already-verified user's open KYC request closes as abandoned (no charge) instead of erroring,
-- so Didit cannot fall back to 'pending' and admins can clear the queue without rejecting.
-- KYC approval always succeeds: the fee takes what the wallet holds and the rest becomes pew_debt,
-- repaid from the next deposit or gift. Low balance never blocks approval.
create or replace function public.kyc_approve(p_request uuid, p_reviewer uuid, p_waive boolean default false)
returns jsonb language plpgsql security definer set search_path to 'public' as $function$
declare r kyc_requests%rowtype; v_balance numeric; v_fee numeric; v_paid numeric := 0; v_debt numeric := 0;
begin
  select * into r from kyc_requests where id = p_request for update;
  if not found then raise exception 'Request not found' using errcode = 'P0002'; end if;
  if r.status = 'approved' then raise exception 'Already approved' using errcode = '23505'; end if;
  if exists (select 1 from user_kyc where user_id = r.user_id and status = 'verified') then
    -- Verified by staff assignment (or another request) meanwhile: close this request without charging.
    update kyc_requests set status = 'abandoned', review_note = 'Already KYC verified', reviewed_by = p_reviewer, updated_at = now() where id = r.id;
    return jsonb_build_object('fee', 0, 'paid', 0, 'debt', 0, 'already_verified', true);
  end if;
  v_fee := case when p_waive then 0 else coalesce(r.fee_pew, 1.4) end;
  if v_fee > 0 then
    insert into wallets (user_id, currency) values (r.user_id, 'PEW') on conflict (user_id) do nothing;
    select balance into v_balance from wallets where user_id = r.user_id for update;
    v_paid := least(v_fee, greatest(coalesce(v_balance, 0), 0));
    v_debt := v_fee - v_paid;
    update wallets set balance = balance - v_paid,
                       withdrawable_balance = greatest(0, least(withdrawable_balance, balance - v_paid)),
                       pew_debt = pew_debt + v_debt, updated_at = now()
     where user_id = r.user_id;
    if v_paid > 0 then
      insert into transactions (user_id, amount, type, description, icon, metadata)
      values (r.user_id, v_paid, 'debit', 'KYC verification fee', 'shield', jsonb_build_object('kyc_request', r.id, 'debt', v_debt));
    end if;
  end if;
  update kyc_requests set status = 'approved', fee_paid = v_paid, pay_later = (r.pay_later or v_debt > 0),
                          reviewed_by = p_reviewer, updated_at = now() where id = r.id;
  insert into user_kyc (user_id, status, legal_name, method, verified_at, updated_at)
  values (r.user_id, 'verified', r.full_name, r.method, now(), now())
  on conflict (user_id) do update set status = 'verified', legal_name = excluded.legal_name, method = excluded.method, verified_at = now(), updated_at = now();
  return jsonb_build_object('fee', v_fee, 'paid', v_paid, 'debt', v_debt);
end $function$;
