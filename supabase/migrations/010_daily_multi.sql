-- =====================================================================
-- Allow several daily tasks on the same day (each with its own audience:
-- all learners or specific learners). A learner sees every task assigned to them for that day.
-- Run once in Supabase → SQL Editor. Requires 009. Safe to run again.
-- =====================================================================

-- Remove every UNIQUE rule on daily_plans(day), whatever its name.
do $$
declare
  r record;
  day_col smallint;
begin
  select attnum into day_col from pg_attribute
  where attrelid = 'public.daily_plans'::regclass and attname = 'day';

  for r in
    select conname from pg_constraint
    where conrelid = 'public.daily_plans'::regclass and contype = 'u' and conkey = array[day_col]
  loop
    execute format('alter table public.daily_plans drop constraint %I', r.conname);
    raise notice 'Dropped constraint %', r.conname;
  end loop;

  for r in
    select i.indexrelid::regclass::text as idx from pg_index i
    where i.indrelid = 'public.daily_plans'::regclass
      and i.indisunique and not i.indisprimary and i.indkey::text = day_col::text
  loop
    execute 'drop index if exists ' || r.idx;
    raise notice 'Dropped index %', r.idx;
  end loop;
end $$;

create index if not exists daily_plans_day_idx on public.daily_plans (day);

-- Check: should return no rows (no "one task per day" rule left).
select conname from pg_constraint
where conrelid = 'public.daily_plans'::regclass and contype = 'u';
