-- =====================================================================
-- Daily tasks: one plan per day, made of items (topic / interview question / test / custom content).
-- * Audience: all learners (who had joined by that day) or selected learners.
-- * Items complete automatically when the learner does the real thing anywhere in the app
--   (topic completed, question answered/rated, test passed). Custom items: "Mark done".
-- * A daily item gives access to its topic/question/test even if the module is locked.
-- * "Day" uses India time (Asia/Kolkata). Late completion is allowed and recorded.
-- Run once in Supabase → SQL Editor. Requires 001–008.
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.daily_plans (
  id           uuid primary key default gen_random_uuid(),
  day          date not null unique,
  title        text not null,
  intro        text,
  audience     text not null default 'all' check (audience in ('all', 'selected')),
  status       text not null default 'draft' check (status in ('draft', 'published')),
  published_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.daily_items (
  id                uuid primary key default gen_random_uuid(),
  plan_id           uuid not null references public.daily_plans (id) on delete cascade,
  type              text not null check (type in ('topic', 'question', 'test', 'custom')),
  ref_id            uuid,                 -- topic / interview question / test id (null for custom)
  title             text not null,
  instructions      text,                 -- optional note from the mentor
  content           text,                 -- custom: markdown
  video_id          text,                 -- custom: optional YouTube id
  requires_response boolean not null default false,  -- custom: learner must write something
  sort_order        int not null default 0,
  created_at        timestamptz not null default now()
);
create index if not exists daily_items_plan_idx on public.daily_items (plan_id, sort_order);
create index if not exists daily_items_ref_idx on public.daily_items (type, ref_id);

create table if not exists public.daily_assignees (
  plan_id uuid not null references public.daily_plans (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  primary key (plan_id, user_id)
);

create table if not exists public.daily_item_completions (
  item_id      uuid not null references public.daily_items (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  completed_at timestamptz not null default now(),
  response     text,
  primary key (item_id, user_id)
);

drop trigger if exists daily_plans_set_updated_at on public.daily_plans;
create trigger daily_plans_set_updated_at before update on public.daily_plans
  for each row execute function public.set_updated_at();

create or replace function public.daily_plans_stamp_published()
returns trigger language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then new.published_at = now(); end if;
  return new;
end;
$$;
drop trigger if exists daily_plans_stamp_published on public.daily_plans;
create trigger daily_plans_stamp_published before insert or update on public.daily_plans
  for each row execute function public.daily_plans_stamp_published();

-- ---------- Helpers ----------
create or replace function public.today_ist()
returns date language sql stable as $$
  select (now() at time zone 'Asia/Kolkata')::date;
$$;

-- Is this plan for this learner? (admins are never "assigned" — they preview)
create or replace function public.is_daily_assigned(p_plan uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.daily_assignees a where a.plan_id = p_plan and a.user_id = p_user)
      or exists (
        select 1 from public.daily_plans d join public.profiles p on p.id = p_user
        where d.id = p_plan and d.audience = 'all' and not p.is_admin
          and (p.created_at at time zone 'Asia/Kolkata')::date <= d.day
      );
$$;

-- A published, already-started plan assigned to the learner contains this item?
create or replace function public.daily_grants(p_type text, p_ref uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.daily_items i join public.daily_plans d on d.id = i.plan_id
    where i.type = p_type and i.ref_id = p_ref and d.status = 'published'
      and d.day <= public.today_ist() and public.is_daily_assigned(d.id, p_user)
  );
$$;

-- Topics: module access (008) OR included in today's/past daily task.
create or replace function public.topic_is_public(p_topic_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.topics t join public.modules m on m.id = t.module_id
    where t.id = p_topic_id and t.is_published and m.is_published
      and (exists (select 1 from public.user_module_access a where a.module_id = m.id and a.user_id = auth.uid())
           or public.daily_grants('topic', t.id))
  );
$$;

create or replace function public.question_is_public(p_question_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.interview_questions q
    where q.id = p_question_id and q.is_published
      and (public.topic_is_public(q.topic_id) or public.daily_grants('question', q.id))
  );
$$;

-- Tests: assigned (007) OR included in a daily task.
create or replace function public.is_assigned(p_test uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.test_assignees a where a.test_id = p_test and a.user_id = p_user)
      or exists (
        select 1 from public.tests t join public.profiles p on p.id = p_user
        where t.id = p_test and t.audience = 'all' and t.published_at is not null
          and p.created_at <= t.published_at and not p.is_admin
      )
      or public.daily_grants('test', p_test, p_user);
$$;

-- Is the real-world condition for an item met? (topic completed / question answered / test passed)
create or replace function public.daily_condition_met(p_type text, p_ref uuid, p_user uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select case p_type
    when 'topic' then exists (select 1 from public.user_topic_progress where user_id = p_user and topic_id = p_ref and completed_at is not null)
    when 'question' then exists (select 1 from public.user_question_answers where user_id = p_user and question_id = p_ref
                                 and (self_rating is not null or submitted_for_review_at is not null))
    when 'test' then public.has_completed_test(p_ref, p_user)
    else false
  end;
$$;

-- Mark matching items done for a learner (used by triggers and sync).
create or replace function public.daily_mark(p_user uuid, p_type text, p_ref uuid)
returns void language sql security definer set search_path = public as $$
  insert into public.daily_item_completions (item_id, user_id)
  select i.id, p_user from public.daily_items i join public.daily_plans d on d.id = i.plan_id
  where i.type = p_type and i.ref_id = p_ref and d.status = 'published'
    and d.day <= public.today_ist() and public.is_daily_assigned(d.id, p_user)
  on conflict do nothing;
$$;

-- ---------- Auto-complete triggers ----------
create or replace function public.daily_on_topic_progress() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.completed_at is not null then perform public.daily_mark(new.user_id, 'topic', new.topic_id); end if;
  return new;
end;
$$;
drop trigger if exists daily_on_topic_progress on public.user_topic_progress;
create trigger daily_on_topic_progress after insert or update of completed_at on public.user_topic_progress
  for each row execute function public.daily_on_topic_progress();

create or replace function public.daily_on_question_answer() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.self_rating is not null or new.submitted_for_review_at is not null then
    perform public.daily_mark(new.user_id, 'question', new.question_id);
  end if;
  return new;
end;
$$;
drop trigger if exists daily_on_question_answer on public.user_question_answers;
create trigger daily_on_question_answer after insert or update on public.user_question_answers
  for each row execute function public.daily_on_question_answer();

create or replace function public.daily_on_test_attempt() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status <> 'in_progress' and public.has_completed_test(new.test_id, new.user_id) then
    perform public.daily_mark(new.user_id, 'test', new.test_id);
  end if;
  return new;
end;
$$;
drop trigger if exists daily_on_test_attempt on public.test_attempts;
create trigger daily_on_test_attempt after update on public.test_attempts
  for each row execute function public.daily_on_test_attempt();

-- ---------- Learner actions ----------
-- Complete items whose condition is already met (e.g. topic finished before the plan existed).
create or replace function public.sync_my_daily()
returns void language sql security definer set search_path = public as $$
  insert into public.daily_item_completions (item_id, user_id)
  select i.id, auth.uid() from public.daily_items i join public.daily_plans d on d.id = i.plan_id
  where i.type <> 'custom' and d.status = 'published' and d.day <= public.today_ist()
    and public.is_daily_assigned(d.id, auth.uid())
    and public.daily_condition_met(i.type, i.ref_id, auth.uid())
  on conflict do nothing;
$$;

-- "Mark done" for custom items (with optional / required written response).
create or replace function public.complete_daily_item(p_item uuid, p_response text default null)
returns void language plpgsql security definer set search_path = public as $$
declare i public.daily_items; d public.daily_plans;
begin
  select * into i from public.daily_items where id = p_item;
  if i.id is null then raise exception 'Task not found.'; end if;
  select * into d from public.daily_plans where id = i.plan_id;
  if d.status <> 'published' or d.day > public.today_ist() or not public.is_daily_assigned(d.id, auth.uid()) then
    raise exception 'This task is not available to you.';
  end if;
  if i.type <> 'custom' and not public.daily_condition_met(i.type, i.ref_id, auth.uid()) then
    raise exception 'Finish it first — it is marked done automatically.';
  end if;
  if i.requires_response and coalesce(btrim(p_response), '') = '' then
    raise exception 'Please write your response first.';
  end if;
  insert into public.daily_item_completions (item_id, user_id, response) values (p_item, auth.uid(), nullif(btrim(p_response), ''))
  on conflict (item_id, user_id) do update set response = coalesce(excluded.response, daily_item_completions.response);
end;
$$;

-- ---------- RLS ----------
alter table public.daily_plans            enable row level security;
alter table public.daily_items            enable row level security;
alter table public.daily_assignees        enable row level security;
alter table public.daily_item_completions enable row level security;

drop policy if exists "Read my daily plans"  on public.daily_plans;
drop policy if exists "Admins manage daily"  on public.daily_plans;
create policy "Read my daily plans" on public.daily_plans for select to authenticated
  using (status = 'published' and day <= public.today_ist() and public.is_daily_assigned(id));
create policy "Admins manage daily" on public.daily_plans for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read my daily items"        on public.daily_items;
drop policy if exists "Admins manage daily items"  on public.daily_items;
create policy "Read my daily items" on public.daily_items for select to authenticated
  using (exists (select 1 from public.daily_plans d where d.id = plan_id and d.status = 'published'
                 and d.day <= public.today_ist() and public.is_daily_assigned(d.id)));
create policy "Admins manage daily items" on public.daily_items for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read own daily assignment"     on public.daily_assignees;
drop policy if exists "Admins manage daily assignees" on public.daily_assignees;
create policy "Read own daily assignment" on public.daily_assignees for select to authenticated using (user_id = auth.uid());
create policy "Admins manage daily assignees" on public.daily_assignees for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read own daily completions"    on public.daily_item_completions;
drop policy if exists "Admins read daily completions" on public.daily_item_completions;
create policy "Read own daily completions" on public.daily_item_completions for select to authenticated using (user_id = auth.uid());
create policy "Admins read daily completions" on public.daily_item_completions for select to authenticated using (public.is_admin());

-- ---------- Privileges ----------
grant select, insert, update, delete on public.daily_plans, public.daily_items, public.daily_assignees to authenticated;
grant select on public.daily_item_completions to authenticated;   -- writes only via functions/triggers

grant execute on function public.today_ist()                         to authenticated;
grant execute on function public.is_daily_assigned(uuid, uuid)        to authenticated;
grant execute on function public.daily_grants(text, uuid, uuid)       to authenticated;
grant execute on function public.daily_condition_met(text, uuid, uuid) to authenticated;
grant execute on function public.sync_my_daily()                     to authenticated;
grant execute on function public.complete_daily_item(uuid, text)     to authenticated;
revoke execute on function public.daily_mark(uuid, text, uuid) from public, anon, authenticated;
