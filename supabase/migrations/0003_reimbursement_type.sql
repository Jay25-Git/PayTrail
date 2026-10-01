-- 0003_reimbursement_type.sql : third payment type for the person ledger
-- Types: expense (shown as "Direct"), advance, reimbursement (repaying someone who paid out of pocket).
-- All three count towards total expenses when the status is paid or verified.

alter table public.transactions drop constraint if exists transactions_type_check;
alter table public.transactions
  add constraint transactions_type_check check (type in ('expense', 'advance', 'reimbursement'));
