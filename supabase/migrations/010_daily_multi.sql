-- =====================================================================
-- Allow several daily tasks on the same day (each with its own audience:
-- all learners or specific learners). A learner sees every task assigned to them for that day.
-- Run once in Supabase → SQL Editor. Requires 009.
-- =====================================================================

alter table public.daily_plans drop constraint if exists daily_plans_day_key;
create index if not exists daily_plans_day_idx on public.daily_plans (day);
