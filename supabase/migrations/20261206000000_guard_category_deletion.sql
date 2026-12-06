create or replace function public.guard_category_deletion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    if old.deleted_at is not null or new.deleted_at is null then
      return new;
    end if;
  end if;

  if exists (
    select 1
    from public.expenses
    where user_id = old.user_id
      and category = old.name
      and deleted_at is null
  ) then
    raise exception using errcode = '23503', message = 'category_in_use';
  end if;

  if tg_op = 'DELETE' then
    return old;
  end if;
  return new;
end;
$$;

revoke all on function public.guard_category_deletion() from public;

drop trigger if exists guard_category_deletion on public.categories;
create trigger guard_category_deletion
before update of deleted_at or delete on public.categories
for each row execute function public.guard_category_deletion();
