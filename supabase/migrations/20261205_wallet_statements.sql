-- Wallet account statements + statement verification (Chasi.md task 5). Expand-only.
alter type public.wallet_transaction_ledger_type add value if not exists 'STATEMENT_FEE';
alter type public.wallet_transaction_ledger_type add value if not exists 'STATEMENT_VERIFY_FEE';

-- 7-year retention: ledger rows removed with an account are archived, not lost.
create table if not exists public.wallet_ledger_archive (
  id uuid primary key,
  wallet_id uuid not null,
  counterpart_id uuid,
  amount numeric not null,
  transaction_type text not null,
  reference_id uuid,
  metadata jsonb,
  created_at timestamptz not null,
  archived_at timestamptz not null default now(),
  retain_until timestamptz not null default now() + interval '7 years'
);
create index if not exists wallet_ledger_archive_wallet_idx on public.wallet_ledger_archive (wallet_id, created_at desc);
alter table public.wallet_ledger_archive enable row level security;

create or replace function public.archive_wallet_ledger_row() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into wallet_ledger_archive (id, wallet_id, counterpart_id, amount, transaction_type, reference_id, metadata, created_at)
  values (old.id, old.wallet_id, old.counterpart_id, old.amount, old.transaction_type::text, old.reference_id, old.metadata, old.created_at)
  on conflict (id) do nothing;
  return old;
end;
$$;
drop trigger if exists wallet_ledger_archive_trg on public.wallet_ledger;
create trigger wallet_ledger_archive_trg before delete on public.wallet_ledger for each row execute function public.archive_wallet_ledger_row();

create table if not exists public.wallet_statements (
  id uuid primary key default gen_random_uuid(),
  statement_code text not null unique check (statement_code ~ '^[A-Z0-9]{6,24}$'),
  user_id uuid not null,
  filter text not null default 'all',
  period_start date not null,
  period_end date not null,
  format text not null default 'pdf' check (format in ('pdf', 'word')),
  fee_pew numeric not null default 0,
  holder jsonb not null default '{}'::jsonb,      -- KYC name/address/contact snapshot
  totals jsonb not null default '{}'::jsonb,
  rows jsonb not null default '[]'::jsonb,         -- immutable snapshot of the lines
  issued_by jsonb not null default '{}'::jsonb,    -- staff name/position/signature/stamp used
  created_at timestamptz not null default now(),
  retain_until timestamptz not null default now() + interval '7 years',
  check (period_end >= period_start and period_end - period_start <= 2557)
);
create index if not exists wallet_statements_user_idx on public.wallet_statements (user_id, created_at desc);
alter table public.wallet_statements enable row level security;

create table if not exists public.statement_verification_codes (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.wallet_statements(id) on delete cascade,
  user_id uuid not null,
  code text not null unique,
  expires_at timestamptz not null,
  max_uses int not null default 3,
  uses int not null default 0,
  is_active boolean not null default true,
  fee_pew numeric not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists statement_codes_statement_idx on public.statement_verification_codes (statement_id);
alter table public.statement_verification_codes enable row level security;

create table if not exists public.statement_verifications (
  id uuid primary key default gen_random_uuid(),
  statement_id uuid not null references public.wallet_statements(id) on delete cascade,
  code_id uuid references public.statement_verification_codes(id) on delete set null,
  verifier_id uuid not null,
  verifier_name text,
  outcome text not null check (outcome in ('verified', 'rejected')),
  reason text,
  created_at timestamptz not null default now(),
  retain_until timestamptz not null default now() + interval '6 months'
);
create index if not exists statement_verifications_statement_idx on public.statement_verifications (statement_id, created_at desc);
create index if not exists statement_verifications_verifier_idx on public.statement_verifications (verifier_id, created_at desc);
alter table public.statement_verifications enable row level security;

-- Debits a wallet fee atomically with its ledger row. Returns the new balance.
create or replace function public.charge_wallet_fee(p_user uuid, p_amount numeric, p_type public.wallet_transaction_ledger_type, p_reference uuid, p_meta jsonb default '{}'::jsonb)
returns numeric language plpgsql security definer set search_path = public as $$
declare v_balance numeric;
begin
  if p_amount <= 0 then select balance into v_balance from wallets where user_id = p_user; return v_balance; end if;
  if exists (select 1 from wallets where user_id = p_user and coalesce(is_locked, false)) then
    raise exception 'Wallet is locked' using errcode = '55006';
  end if;
  update wallets set balance = balance - p_amount,
         withdrawable_balance = greatest(0, least(withdrawable_balance, balance - p_amount)),
         updated_at = now()
   where user_id = p_user and balance >= p_amount and not coalesce(is_locked, false)
  returning balance into v_balance;
  if v_balance is null then raise exception 'Insufficient PEW balance' using errcode = '22023'; end if;
  insert into wallet_ledger (wallet_id, amount, transaction_type, reference_id, metadata)
  values (p_user, -p_amount, p_type, p_reference, p_meta);
  return v_balance;
end;
$$;
revoke all on function public.charge_wallet_fee(uuid, numeric, public.wallet_transaction_ledger_type, uuid, jsonb) from public, anon, authenticated;

-- Records a successful external verification atomically: the statement row lock
-- serialises concurrent checks so the 3-use and 2-verifier limits cannot be raced.
create or replace function public.record_statement_verification(p_statement uuid, p_code uuid, p_verifier uuid, p_name text, p_max_external int default 2)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_code record; v_count int;
begin
  perform 1 from wallet_statements where id = p_statement for update;
  select * into v_code from statement_verification_codes where id = p_code and statement_id = p_statement for update;
  if v_code is null or not v_code.is_active or v_code.expires_at <= now() or v_code.uses >= v_code.max_uses then
    return jsonb_build_object('ok', false, 'reason', 'This verification code is no longer valid');
  end if;
  select count(distinct verifier_id) into v_count from statement_verifications
   where statement_id = p_statement and outcome = 'verified' and verifier_id <> p_verifier;
  if v_count >= p_max_external and not exists (select 1 from statement_verifications where statement_id = p_statement and outcome = 'verified' and verifier_id = p_verifier) then
    return jsonb_build_object('ok', false, 'reason', format('This statement has already been verified by %s external parties', p_max_external));
  end if;
  update statement_verification_codes set uses = uses + 1, updated_at = now() where id = p_code;
  insert into statement_verifications (statement_id, code_id, verifier_id, verifier_name, outcome)
  values (p_statement, p_code, p_verifier, p_name, 'verified');
  return jsonb_build_object('ok', true, 'uses_left', v_code.max_uses - v_code.uses - 1);
end;
$$;
revoke all on function public.record_statement_verification(uuid, uuid, uuid, text, int) from public, anon, authenticated;

-- Worker: purge expired verification history (6 months) and statements past retention (7 years).
create or replace function public.purge_statement_retention() returns int
language plpgsql security definer set search_path = public as $$
declare a int; b int; c int;
begin
  delete from statement_verifications where retain_until < now(); get diagnostics a = row_count;
  delete from wallet_statements where retain_until < now(); get diagnostics b = row_count;
  delete from wallet_ledger_archive where retain_until < now(); get diagnostics c = row_count;
  return a + b + c;
end;
$$;
revoke all on function public.purge_statement_retention() from public, anon, authenticated;
