-- Debt withheld from incoming funds is recorded as a debit, so statements match the wallet balance.
create or replace function public.settle_pew_debt() returns trigger language plpgsql as $$
declare v_settle numeric;
begin
  if new.pew_debt > 0 and new.balance > coalesce(old.balance, 0) then
    v_settle := least(new.balance - coalesce(old.balance, 0), new.pew_debt);
    new.balance := new.balance - v_settle;
    new.pew_debt := new.pew_debt - v_settle;
    new.withdrawable_balance := least(new.withdrawable_balance, new.balance);
    insert into public.transactions (user_id, amount, type, description, icon, metadata)
    values (new.user_id, v_settle, 'debit', 'KYC verification fee (repaid)', 'shield', jsonb_build_object('debt_repayment', true));
  end if;
  return new;
end $$;
