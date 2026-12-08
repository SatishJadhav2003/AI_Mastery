-- =====================================================================
-- Phase 4: tests, assignment, attempts, grading and the content lock.
-- Run once in Supabase → SQL Editor. Requires 001–005.
--
-- Key rules (enforced here, not just in the app):
--   * Answer keys live in test_question_keys — admins only.
--   * Learners only see a test's questions after starting an attempt.
--   * Timer, 10-minute retake break and grading run in the database.
--   * A pending required test hides learning content via RLS.
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.tests (
  id                  uuid primary key default gen_random_uuid(),
  title               text not null,
  description         text,
  time_limit_min      int  check (time_limit_min is null or time_limit_min between 1 and 600),
  pass_percent        int  not null default 60 check (pass_percent between 1 and 100),
  unlock_rule         text not null default 'pass' check (unlock_rule in ('pass', 'attempt')),
  retake_cooldown_min int  not null default 10 check (retake_cooldown_min between 0 and 1440),
  audience            text not null default 'all' check (audience in ('all', 'selected')),
  shuffle             boolean not null default true,
  show_answers        text not null default 'after_pass' check (show_answers in ('after_pass', 'after_close', 'never')),
  is_required         boolean not null default true,
  status              text not null default 'draft' check (status in ('draft', 'published', 'closed')),
  starts_at           timestamptz,
  due_at              timestamptz,
  published_at        timestamptz,
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

create table if not exists public.test_questions (
  id             uuid primary key default gen_random_uuid(),
  test_id        uuid not null references public.tests (id) on delete cascade,
  type           text not null check (type in ('single', 'multi', 'true_false', 'short')),
  question       text not null,
  options        jsonb not null default '[]',   -- [{ "id": "a", "text": "..." }]
  points         numeric not null default 1 check (points > 0),
  partial_credit boolean not null default false, -- multi only
  sort_order     int not null default 0,
  created_at     timestamptz not null default now()
);
create index if not exists test_questions_test_idx on public.test_questions (test_id, sort_order);

-- Answer keys are separate so learners can never select them.
-- correct: single → "a", multi → ["a","c"], true_false → true/false, short → "model answer text"
create table if not exists public.test_question_keys (
  question_id uuid primary key references public.test_questions (id) on delete cascade,
  correct     jsonb,
  explanation text
);

create table if not exists public.test_assignees (
  test_id     uuid not null references public.tests (id) on delete cascade,
  user_id     uuid not null references public.profiles (id) on delete cascade,
  assigned_by uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz not null default now(),
  primary key (test_id, user_id)
);

create table if not exists public.test_unlock_overrides (
  test_id    uuid not null references public.tests (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  granted_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (test_id, user_id)
);

create table if not exists public.test_attempts (
  id           uuid primary key default gen_random_uuid(),
  test_id      uuid not null references public.tests (id) on delete cascade,
  user_id      uuid not null references public.profiles (id) on delete cascade,
  attempt_no   int  not null default 1,
  status       text not null default 'in_progress' check (status in ('in_progress', 'submitted', 'graded')),
  started_at   timestamptz not null default now(),
  deadline_at  timestamptz,
  submitted_at timestamptz,
  score        numeric,
  max_score    numeric,
  percent      numeric,
  passed       boolean
);
create index if not exists test_attempts_user_idx on public.test_attempts (user_id, test_id, started_at desc);

create table if not exists public.test_answers (
  attempt_id     uuid not null references public.test_attempts (id) on delete cascade,
  question_id    uuid not null references public.test_questions (id) on delete cascade,
  answer         jsonb,
  is_correct     boolean,
  points_awarded numeric,          -- null = waiting for grading (short answers)
  ai_score       numeric,
  ai_feedback    text,
  feedback       text,             -- admin's note on a short answer
  graded_by      uuid references public.profiles (id) on delete set null,
  graded_at      timestamptz,
  updated_at     timestamptz not null default now(),
  primary key (attempt_id, question_id)
);

-- ---------- Triggers ----------
drop trigger if exists tests_set_updated_at on public.tests;
create trigger tests_set_updated_at before update on public.tests
  for each row execute function public.set_updated_at();

-- Stamp published_at the first time a test is published ("all learners" = everyone who had joined by then).
create or replace function public.tests_stamp_published()
returns trigger language plpgsql as $$
begin
  if new.status = 'published' and new.published_at is null then
    new.published_at = now();
  end if;
  return new;
end;
$$;
drop trigger if exists tests_stamp_published on public.tests;
create trigger tests_stamp_published before insert or update on public.tests
  for each row execute function public.tests_stamp_published();

-- ---------- Helper functions ----------
create or replace function public.is_assigned(p_test uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.test_assignees a where a.test_id = p_test and a.user_id = p_user)
      or exists (
        select 1 from public.tests t join public.profiles p on p.id = p_user
        where t.id = p_test and t.audience = 'all' and t.published_at is not null
          and p.created_at <= t.published_at and not p.is_admin
      );
$$;

-- Has the learner satisfied the test's unlock rule?
create or replace function public.has_completed_test(p_test uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.test_attempts a join public.tests t on t.id = a.test_id
    where a.test_id = p_test and a.user_id = p_user
      and (a.passed or (t.unlock_rule = 'attempt' and a.status in ('submitted', 'graded')))
  ) or exists (select 1 from public.test_unlock_overrides o where o.test_id = p_test and o.user_id = p_user);
$$;

-- Required tests the current learner must pass before using the app.
create or replace function public.my_pending_tests()
returns setof public.tests language sql security definer set search_path = public stable as $$
  select t.* from public.tests t
  where not public.is_admin()
    and t.status = 'published' and t.is_required
    and (t.starts_at is null or t.starts_at <= now())
    and public.is_assigned(t.id, auth.uid())
    and not public.has_completed_test(t.id, auth.uid())
  order by t.published_at;
$$;

create or replace function public.has_pending_test()
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.my_pending_tests());
$$;

-- Recalculate an attempt's score once every answer has points.
create or replace function public.finalize_attempt(p_attempt uuid)
returns void language plpgsql security definer set search_path = public as $$
declare
  v_max numeric; v_score numeric; v_pending int; v_pass int;
begin
  select coalesce(sum(q.points), 0) into v_max
    from public.test_questions q join public.test_attempts a on a.test_id = q.test_id where a.id = p_attempt;
  select coalesce(sum(points_awarded), 0), count(*) filter (where points_awarded is null)
    into v_score, v_pending from public.test_answers where attempt_id = p_attempt;
  select t.pass_percent into v_pass from public.tests t join public.test_attempts a on a.test_id = t.id where a.id = p_attempt;

  update public.test_attempts set
    max_score = v_max,
    score     = v_score,
    percent   = case when v_max > 0 then round(v_score / v_max * 100, 1) else 0 end,
    status    = case when v_pending > 0 then 'submitted' else 'graded' end,
    passed    = case when v_pending > 0 then null
                     else (case when v_max > 0 then v_score / v_max * 100 else 0 end) >= v_pass end
  where id = p_attempt;
end;
$$;

-- ---------- Learner actions ----------
create or replace function public.submit_test_attempt(p_attempt uuid)
returns public.test_attempts language plpgsql security definer set search_path = public as $$
declare
  a public.test_attempts; q record; ans jsonb; pts numeric; ok boolean;
  hit int; miss int; total int;
begin
  select * into a from public.test_attempts where id = p_attempt for update;
  if a.id is null or (a.user_id <> auth.uid() and not public.is_admin()) then raise exception 'Attempt not found.'; end if;
  if a.status <> 'in_progress' then return a; end if;

  for q in
    select tq.id, tq.type, tq.points, tq.partial_credit, k.correct
    from public.test_questions tq left join public.test_question_keys k on k.question_id = tq.id
    where tq.test_id = a.test_id
  loop
    select answer into ans from public.test_answers where attempt_id = a.id and question_id = q.id;
    pts := 0; ok := false;

    if q.type = 'short' then
      if ans is not null and coalesce(btrim(ans #>> '{}'), '') <> '' then
        -- needs grading (AI suggestion + admin confirmation)
        insert into public.test_answers (attempt_id, question_id, answer) values (a.id, q.id, ans)
        on conflict (attempt_id, question_id) do update set points_awarded = null, is_correct = null;
        continue;
      end if;
    elsif q.type in ('single', 'true_false') then
      ok := ans is not null and q.correct is not null and ans = q.correct;
      pts := case when ok then q.points else 0 end;
    elsif q.type = 'multi' then
      if jsonb_typeof(ans) = 'array' and jsonb_typeof(q.correct) = 'array' then
        total := jsonb_array_length(q.correct);
        select count(*) filter (where e.val in (select jsonb_array_elements_text(q.correct))),
               count(*) filter (where e.val not in (select jsonb_array_elements_text(q.correct)))
          into hit, miss from (select distinct v as val from jsonb_array_elements_text(ans) as t(v)) as e;
        ok := hit = total and miss = 0;
        if ok then pts := q.points;
        elsif q.partial_credit and total > 0 then pts := round(greatest(0, (hit - miss)::numeric / total) * q.points, 2);
        end if;
      end if;
    end if;

    insert into public.test_answers (attempt_id, question_id, answer, is_correct, points_awarded, graded_at)
    values (a.id, q.id, ans, ok, pts, now())
    on conflict (attempt_id, question_id) do update
      set is_correct = excluded.is_correct, points_awarded = excluded.points_awarded, graded_at = now();
  end loop;

  update public.test_attempts set submitted_at = now(), status = 'submitted' where id = a.id;
  perform public.finalize_attempt(a.id);
  select * into a from public.test_attempts where id = p_attempt;
  return a;
end;
$$;

create or replace function public.start_test_attempt(p_test uuid)
returns public.test_attempts language plpgsql security definer set search_path = public as $$
declare
  t public.tests; a public.test_attempts; last_sub timestamptz; n int; wait_s int;
begin
  select * into t from public.tests where id = p_test;
  if t.id is null or t.status <> 'published' then raise exception 'This test is not available.'; end if;
  if not public.is_admin() and not public.is_assigned(p_test, auth.uid()) then raise exception 'This test is not assigned to you.'; end if;
  if t.starts_at is not null and t.starts_at > now() and not public.is_admin() then raise exception 'This test has not started yet.'; end if;

  -- Resume an attempt in progress (or submit it if its time is up).
  select * into a from public.test_attempts
   where test_id = p_test and user_id = auth.uid() and status = 'in_progress' order by started_at desc limit 1;
  if a.id is not null then
    if a.deadline_at is null or a.deadline_at > now() then return a; end if;
    perform public.submit_test_attempt(a.id);
  end if;

  if exists (select 1 from public.test_attempts where test_id = p_test and user_id = auth.uid() and passed) then
    raise exception 'You have already passed this test.';
  end if;
  if exists (select 1 from public.test_attempts where test_id = p_test and user_id = auth.uid() and status = 'submitted') then
    raise exception 'Your last attempt is waiting for review.';
  end if;

  select max(submitted_at) into last_sub from public.test_attempts where test_id = p_test and user_id = auth.uid();
  if last_sub is not null and not public.is_admin()
     and last_sub + make_interval(mins => t.retake_cooldown_min) > now() then
    wait_s := ceil(extract(epoch from (last_sub + make_interval(mins => t.retake_cooldown_min) - now())));
    raise exception 'COOLDOWN:%', wait_s;
  end if;

  select count(*) + 1 into n from public.test_attempts where test_id = p_test and user_id = auth.uid();
  insert into public.test_attempts (test_id, user_id, attempt_no, deadline_at)
  values (p_test, auth.uid(), n,
          case when t.time_limit_min is null then null else now() + make_interval(mins => t.time_limit_min) end)
  returning * into a;
  return a;
end;
$$;

create or replace function public.save_test_answer(p_attempt uuid, p_question uuid, p_answer jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare a public.test_attempts;
begin
  select * into a from public.test_attempts where id = p_attempt;
  if a.id is null or a.user_id <> auth.uid() then raise exception 'Attempt not found.'; end if;
  if a.status <> 'in_progress' then raise exception 'This attempt is already submitted.'; end if;
  if a.deadline_at is not null and now() > a.deadline_at + interval '15 seconds' then raise exception 'Time is up.'; end if;
  if not exists (select 1 from public.test_questions where id = p_question and test_id = a.test_id) then
    raise exception 'Question not in this test.';
  end if;
  insert into public.test_answers (attempt_id, question_id, answer, updated_at) values (p_attempt, p_question, p_answer, now())
  on conflict (attempt_id, question_id) do update set answer = excluded.answer, updated_at = now();
end;
$$;

-- Correct answers + explanations for an attempt — only when the rules allow it.
create or replace function public.get_attempt_review(p_attempt uuid)
returns table (question_id uuid, correct jsonb, explanation text)
language plpgsql security definer set search_path = public stable as $$
declare a public.test_attempts; t public.tests; allowed boolean;
begin
  select * into a from public.test_attempts where id = p_attempt;
  if a.id is null then return; end if;
  select * into t from public.tests where id = a.test_id;
  allowed := public.is_admin() or (
    a.user_id = auth.uid() and (
      (t.show_answers = 'after_pass' and exists (select 1 from public.test_attempts x where x.test_id = t.id and x.user_id = a.user_id and x.passed))
      or (t.show_answers in ('after_pass', 'after_close') and t.status = 'closed')
    )
  );
  if not allowed then return; end if;
  return query select k.question_id, k.correct, k.explanation
    from public.test_question_keys k join public.test_questions q on q.id = k.question_id where q.test_id = a.test_id;
end;
$$;

-- ---------- Admin actions ----------
create or replace function public.admin_grade_answer(p_attempt uuid, p_question uuid, p_points numeric, p_feedback text default null)
returns void language plpgsql security definer set search_path = public as $$
declare max_pts numeric;
begin
  if not public.is_admin() then raise exception 'Admins only.'; end if;
  select points into max_pts from public.test_questions where id = p_question;
  update public.test_answers set
    points_awarded = greatest(0, least(p_points, max_pts)),
    is_correct     = p_points >= max_pts,
    feedback       = p_feedback,
    graded_by      = auth.uid(),
    graded_at      = now()
  where attempt_id = p_attempt and question_id = p_question;
  perform public.finalize_attempt(p_attempt);
end;
$$;

-- ---------- Content lock: hide learning content while a required test is pending ----------
drop policy if exists "Read published modules" on public.modules;
create policy "Read published modules" on public.modules for select to authenticated
  using ((is_published and not public.has_pending_test()) or public.is_admin());

drop policy if exists "Read published topics" on public.topics;
create policy "Read published topics" on public.topics for select to authenticated
  using ((public.topic_is_public(id) and not public.has_pending_test()) or public.is_admin());

drop policy if exists "Read published blocks" on public.topic_blocks;
create policy "Read published blocks" on public.topic_blocks for select to authenticated
  using ((public.topic_is_public(topic_id) and not public.has_pending_test()) or public.is_admin());

drop policy if exists "Read published questions" on public.interview_questions;
create policy "Read published questions" on public.interview_questions for select to authenticated
  using ((public.question_is_public(id) and not public.has_pending_test()) or public.is_admin());

-- ---------- Row Level Security for test tables ----------
alter table public.tests                 enable row level security;
alter table public.test_questions        enable row level security;
alter table public.test_question_keys    enable row level security;
alter table public.test_assignees        enable row level security;
alter table public.test_unlock_overrides enable row level security;
alter table public.test_attempts         enable row level security;
alter table public.test_answers          enable row level security;

drop policy if exists "Read assigned tests"  on public.tests;
drop policy if exists "Admins manage tests"  on public.tests;
create policy "Read assigned tests" on public.tests for select to authenticated
  using (status <> 'draft' and public.is_assigned(id));
create policy "Admins manage tests" on public.tests for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- Questions (without answers) become visible once the learner has started an attempt.
drop policy if exists "Read questions of started tests" on public.test_questions;
drop policy if exists "Admins manage test questions"     on public.test_questions;
create policy "Read questions of started tests" on public.test_questions for select to authenticated
  using (exists (select 1 from public.test_attempts a where a.test_id = test_questions.test_id and a.user_id = auth.uid()));
create policy "Admins manage test questions" on public.test_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Admins manage keys" on public.test_question_keys;
create policy "Admins manage keys" on public.test_question_keys for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read own assignment"     on public.test_assignees;
drop policy if exists "Admins manage assignees" on public.test_assignees;
create policy "Read own assignment" on public.test_assignees for select to authenticated using (user_id = auth.uid());
create policy "Admins manage assignees" on public.test_assignees for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read own overrides"      on public.test_unlock_overrides;
drop policy if exists "Admins manage overrides" on public.test_unlock_overrides;
create policy "Read own overrides" on public.test_unlock_overrides for select to authenticated using (user_id = auth.uid());
create policy "Admins manage overrides" on public.test_unlock_overrides for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

drop policy if exists "Read own attempts"    on public.test_attempts;
drop policy if exists "Admins read attempts" on public.test_attempts;
drop policy if exists "Admins delete attempts" on public.test_attempts;
create policy "Read own attempts" on public.test_attempts for select to authenticated using (user_id = auth.uid());
create policy "Admins read attempts" on public.test_attempts for select to authenticated using (public.is_admin());
create policy "Admins delete attempts" on public.test_attempts for delete to authenticated using (public.is_admin());

drop policy if exists "Read own test answers"    on public.test_answers;
drop policy if exists "Admins read test answers" on public.test_answers;
create policy "Read own test answers" on public.test_answers for select to authenticated
  using (exists (select 1 from public.test_attempts a where a.id = attempt_id and a.user_id = auth.uid()));
create policy "Admins read test answers" on public.test_answers for select to authenticated using (public.is_admin());

-- ---------- Privileges ----------
grant select, insert, update, delete on public.tests, public.test_questions, public.test_question_keys,
  public.test_assignees, public.test_unlock_overrides to authenticated;
grant select, delete on public.test_attempts to authenticated;   -- writes only through the functions above
grant select on public.test_answers to authenticated;

grant execute on function public.is_assigned(uuid, uuid)                       to authenticated;
grant execute on function public.has_completed_test(uuid, uuid)                to authenticated;
grant execute on function public.my_pending_tests()                            to authenticated;
grant execute on function public.has_pending_test()                            to authenticated;
grant execute on function public.start_test_attempt(uuid)                      to authenticated;
grant execute on function public.save_test_answer(uuid, uuid, jsonb)           to authenticated;
grant execute on function public.submit_test_attempt(uuid)                     to authenticated;
grant execute on function public.get_attempt_review(uuid)                      to authenticated;
grant execute on function public.admin_grade_answer(uuid, uuid, numeric, text) to authenticated;
revoke execute on function public.finalize_attempt(uuid) from public, anon, authenticated;
grant  execute on function public.finalize_attempt(uuid) to service_role;

-- Edge Function (service role) reads questions/keys/answers and writes AI suggestions.
grant select on public.tests, public.test_questions, public.test_question_keys, public.test_attempts to service_role;
grant select, update on public.test_answers to service_role;
