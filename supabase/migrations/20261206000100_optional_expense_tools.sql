alter table public.expenses add column if not exists note text
  check (char_length(note) <= 500);

create table if not exists public.category_budgets (
  user_id uuid not null references auth.users(id) on delete cascade,
  category_id text not null,
  amount numeric not null check (amount > 0 and amount < 1000000000000),
  primary key (user_id, category_id)
);

create table if not exists public.recurring_expenses (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  label text not null check (char_length(trim(label)) between 1 and 100),
  category_id text not null,
  amount numeric not null check (amount > 0 and amount < 1000000000000),
  next_due date not null,
  billing_day integer not null check (billing_day between 1 and 31)
);

alter table public.category_budgets enable row level security;
alter table public.recurring_expenses enable row level security;

create policy "Manage own category budgets" on public.category_budgets
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));
create policy "Manage own recurring expenses" on public.recurring_expenses
  for all to authenticated using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

grant select, insert, update, delete on public.category_budgets to authenticated;
grant select, insert, update, delete on public.recurring_expenses to authenticated;

create or replace function public.record_recurring_expense(
  recurring_id uuid, expected_due date, paid_on date
)
returns date
language plpgsql
security invoker
set search_path = ''
as $$
declare
  item public.recurring_expenses%rowtype;
  category_name text;
  next_month date;
  next_date date;
begin
  select * into item from public.recurring_expenses
  where id = recurring_id and user_id = auth.uid() for update;

  if not found or item.next_due is distinct from expected_due then
    raise exception 'This payment has already been recorded or the schedule changed.';
  end if;
  if paid_on is null or paid_on < item.next_due then
    raise exception 'The payment date must be on or after the due date.';
  end if;

  select name into category_name from public.categories
  where id::text = item.category_id and user_id = item.user_id and deleted_at is null
  for share;
  if not found then
    raise exception 'Choose an active category before recording this payment.';
  end if;

  insert into public.expenses (user_id, category, amount, date, note)
  values (item.user_id, category_name, item.amount, paid_on, item.label);

  next_month := (date_trunc('month', item.next_due::timestamp) + interval '1 month')::date;
  next_date := least(next_month + (item.billing_day - 1),
    (next_month + interval '1 month - 1 day')::date);
  update public.recurring_expenses set next_due = next_date where id = item.id;
  return next_date;
end;
$$;

revoke all on function public.record_recurring_expense(uuid, date, date) from public;
grant execute on function public.record_recurring_expense(uuid, date, date) to authenticated;
