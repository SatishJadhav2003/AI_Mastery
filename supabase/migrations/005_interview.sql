-- =====================================================================
-- Phase 3: interview questions, learner answers, admin reviews,
-- AI feedback (written only by the Edge Function), bookmarks.
-- Run once in Supabase → SQL Editor. Requires 001, 002, 004.
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.interview_questions (
  id           uuid primary key default gen_random_uuid(),
  topic_id     uuid not null references public.topics (id) on delete cascade,
  question     text not null,
  answer       text not null default '',          -- reference answer (markdown)
  difficulty   text not null default 'beginner' check (difficulty in ('beginner', 'intermediate', 'advanced')),
  type         text not null default 'concept'   check (type in ('concept', 'scenario', 'coding', 'system-design')),
  tags         text[] not null default '{}',
  note         text,                               -- e.g. "Common in product-company AI rounds"
  sort_order   int  not null default 0,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists interview_questions_topic_idx on public.interview_questions (topic_id, sort_order);

create table if not exists public.user_question_answers (
  user_id                 uuid not null references public.profiles (id) on delete cascade,
  question_id             uuid not null references public.interview_questions (id) on delete cascade,
  answer_text             text not null default '',
  self_rating             text check (self_rating in ('needs_work', 'okay', 'nailed')),
  revealed_at             timestamptz,
  submitted_for_review_at timestamptz,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  primary key (user_id, question_id)
);
create index if not exists uqa_review_idx on public.user_question_answers (submitted_for_review_at) where submitted_for_review_at is not null;

create table if not exists public.answer_reviews (
  user_id      uuid not null,
  question_id  uuid not null,
  reviewer_id  uuid references public.profiles (id) on delete set null,
  feedback     text not null,
  rating       text not null check (rating in ('needs_work', 'okay', 'strong')),
  reviewed_at  timestamptz not null default now(),
  seen_at      timestamptz,
  primary key (user_id, question_id),
  foreign key (user_id, question_id) references public.user_question_answers (user_id, question_id) on delete cascade
);

create table if not exists public.answer_ai_feedback (
  user_id          uuid not null,
  question_id      uuid not null,
  score            int  not null check (score between 0 and 10),
  strengths        text[] not null default '{}',
  gaps             text[] not null default '{}',
  improved_answer  text not null default '',
  answer_snapshot  text not null default '',   -- the answer text that was graded
  model            text,
  created_at       timestamptz not null default now(),
  primary key (user_id, question_id),
  foreign key (user_id, question_id) references public.user_question_answers (user_id, question_id) on delete cascade
);

create table if not exists public.ai_feedback_usage (
  user_id  uuid not null references public.profiles (id) on delete cascade,
  day      date not null default current_date,
  count    int  not null default 0,
  primary key (user_id, day)
);

create table if not exists public.user_question_bookmarks (
  user_id     uuid not null references public.profiles (id) on delete cascade,
  question_id uuid not null references public.interview_questions (id) on delete cascade,
  created_at  timestamptz not null default now(),
  primary key (user_id, question_id)
);

-- ---------- updated_at triggers ----------
drop trigger if exists interview_questions_set_updated_at on public.interview_questions;
create trigger interview_questions_set_updated_at before update on public.interview_questions
  for each row execute function public.set_updated_at();

drop trigger if exists uqa_set_updated_at on public.user_question_answers;
create trigger uqa_set_updated_at before update on public.user_question_answers
  for each row execute function public.set_updated_at();

-- ---------- Helper functions ----------
create or replace function public.question_is_public(p_question_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.interview_questions q
    where q.id = p_question_id and q.is_published and public.topic_is_public(q.topic_id)
  );
$$;

-- Learner marks their own reviews as seen (they can't edit anything else on a review).
create or replace function public.mark_reviews_seen(p_question_ids uuid[] default null)
returns void language sql security definer set search_path = public as $$
  update public.answer_reviews
     set seen_at = now()
   where user_id = auth.uid() and seen_at is null
     and (p_question_ids is null or question_id = any (p_question_ids));
$$;

-- Atomically use one AI request from today's quota. Only the Edge Function (service role) may call it.
create or replace function public.consume_ai_quota(p_user_id uuid, p_limit int)
returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  insert into public.ai_feedback_usage (user_id, day, count) values (p_user_id, current_date, 1)
  on conflict (user_id, day) do update set count = ai_feedback_usage.count + 1
  returning count into used;
  if used > p_limit then
    update public.ai_feedback_usage set count = count - 1 where user_id = p_user_id and day = current_date;
    return false;
  end if;
  return true;
end;
$$;

-- ---------- Row Level Security ----------
alter table public.interview_questions     enable row level security;
alter table public.user_question_answers   enable row level security;
alter table public.answer_reviews          enable row level security;
alter table public.answer_ai_feedback      enable row level security;
alter table public.ai_feedback_usage       enable row level security;
alter table public.user_question_bookmarks enable row level security;

-- questions
drop policy if exists "Read published questions" on public.interview_questions;
drop policy if exists "Admins manage questions"  on public.interview_questions;
create policy "Read published questions" on public.interview_questions for select to authenticated
  using (public.question_is_public(id) or public.is_admin());
create policy "Admins manage questions" on public.interview_questions for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- answers: private to the learner (+ admin can read)
drop policy if exists "Read own answers"     on public.user_question_answers;
drop policy if exists "Admins read answers"  on public.user_question_answers;
drop policy if exists "Insert own answers"   on public.user_question_answers;
drop policy if exists "Update own answers"   on public.user_question_answers;
drop policy if exists "Delete own answers"   on public.user_question_answers;
create policy "Read own answers" on public.user_question_answers for select to authenticated
  using (user_id = auth.uid());
create policy "Admins read answers" on public.user_question_answers for select to authenticated
  using (public.is_admin());
create policy "Insert own answers" on public.user_question_answers for insert to authenticated
  with check (user_id = auth.uid() and (public.question_is_public(question_id) or public.is_admin()));
create policy "Update own answers" on public.user_question_answers for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Delete own answers" on public.user_question_answers for delete to authenticated
  using (user_id = auth.uid());

-- reviews: learner reads own; only admins write
drop policy if exists "Read own reviews"      on public.answer_reviews;
drop policy if exists "Admins manage reviews" on public.answer_reviews;
create policy "Read own reviews" on public.answer_reviews for select to authenticated
  using (user_id = auth.uid());
create policy "Admins manage reviews" on public.answer_reviews for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- AI feedback: read own (+ admin). No write policies: only the Edge Function (service role) writes.
drop policy if exists "Read own AI feedback"    on public.answer_ai_feedback;
drop policy if exists "Admins read AI feedback" on public.answer_ai_feedback;
create policy "Read own AI feedback" on public.answer_ai_feedback for select to authenticated
  using (user_id = auth.uid());
create policy "Admins read AI feedback" on public.answer_ai_feedback for select to authenticated
  using (public.is_admin());

-- AI usage: read own (to show remaining requests)
drop policy if exists "Read own AI usage" on public.ai_feedback_usage;
create policy "Read own AI usage" on public.ai_feedback_usage for select to authenticated
  using (user_id = auth.uid());

-- bookmarks: own only
drop policy if exists "Manage own bookmarks" on public.user_question_bookmarks;
create policy "Manage own bookmarks" on public.user_question_bookmarks for all to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- ---------- Table privileges (RLS above still decides which rows) ----------
grant select, insert, update, delete on public.interview_questions     to authenticated;
grant select, insert, update, delete on public.user_question_answers   to authenticated;
grant select, insert, update, delete on public.answer_reviews          to authenticated;
grant select                         on public.answer_ai_feedback      to authenticated;
grant select                         on public.ai_feedback_usage       to authenticated;
grant select, insert, delete         on public.user_question_bookmarks to authenticated;

grant execute on function public.question_is_public(uuid)  to authenticated;
grant execute on function public.mark_reviews_seen(uuid[]) to authenticated;

-- Only the server (Edge Function, service role) may consume AI quota or write AI feedback.
revoke execute on function public.consume_ai_quota(uuid, int) from public, anon, authenticated;
grant  execute on function public.consume_ai_quota(uuid, int) to service_role;
grant select on public.profiles, public.interview_questions, public.user_question_answers to service_role;
grant select, insert, update, delete on public.answer_ai_feedback, public.ai_feedback_usage to service_role;
