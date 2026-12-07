-- =====================================================================
-- Phase 2: modules, topics, content blocks, user progress
-- Run once in Supabase Dashboard → SQL Editor → New query → Run.
-- Requires 001_profiles.sql (uses public.is_admin()).
-- =====================================================================

-- ---------- Tables ----------
create table if not exists public.modules (
  id           uuid primary key default gen_random_uuid(),
  title        text not null,
  description  text,
  sort_order   int  not null default 0,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table if not exists public.topics (
  id           uuid primary key default gen_random_uuid(),
  module_id    uuid not null references public.modules (id) on delete cascade,
  slug         text not null unique check (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
  title        text not null,
  description  text,
  difficulty   text not null default 'beginner' check (difficulty in ('beginner', 'intermediate', 'advanced')),
  est_minutes  int  not null default 10 check (est_minutes > 0),
  sort_order   int  not null default 0,
  is_published boolean not null default false,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);
create index if not exists topics_module_idx on public.topics (module_id, sort_order);

create table if not exists public.topic_blocks (
  id          uuid primary key default gen_random_uuid(),
  topic_id    uuid not null references public.topics (id) on delete cascade,
  type        text not null check (type in ('text', 'video', 'notes')),
  title       text,                       -- optional heading / video caption
  content     text not null default '',   -- markdown (text, notes) or YouTube video ID (video)
  sort_order  int  not null default 0,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
create index if not exists topic_blocks_topic_idx on public.topic_blocks (topic_id, sort_order);

create table if not exists public.user_topic_progress (
  user_id         uuid not null references auth.users (id) on delete cascade,
  topic_id        uuid not null references public.topics (id) on delete cascade,
  completed_at    timestamptz,
  last_viewed_at  timestamptz not null default now(),
  primary key (user_id, topic_id)
);

-- ---------- updated_at triggers (set_updated_at() comes from 001) ----------
drop trigger if exists modules_set_updated_at on public.modules;
create trigger modules_set_updated_at before update on public.modules
  for each row execute function public.set_updated_at();

drop trigger if exists topics_set_updated_at on public.topics;
create trigger topics_set_updated_at before update on public.topics
  for each row execute function public.set_updated_at();

drop trigger if exists topic_blocks_set_updated_at on public.topic_blocks;
create trigger topic_blocks_set_updated_at before update on public.topic_blocks
  for each row execute function public.set_updated_at();

-- ---------- Row Level Security ----------
alter table public.modules             enable row level security;
alter table public.topics              enable row level security;
alter table public.topic_blocks        enable row level security;
alter table public.user_topic_progress enable row level security;

-- Is this topic visible to normal users? (topic AND its module published)
create or replace function public.topic_is_public(p_topic_id uuid)
returns boolean
language sql
security definer
set search_path = public
stable
as $$
  select exists (
    select 1 from public.topics t
    join public.modules m on m.id = t.module_id
    where t.id = p_topic_id and t.is_published and m.is_published
  );
$$;

-- modules
drop policy if exists "Read published modules" on public.modules;
drop policy if exists "Admins manage modules"  on public.modules;
create policy "Read published modules" on public.modules for select to authenticated
  using (is_published or public.is_admin());
create policy "Admins manage modules" on public.modules for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- topics
drop policy if exists "Read published topics" on public.topics;
drop policy if exists "Admins manage topics"  on public.topics;
create policy "Read published topics" on public.topics for select to authenticated
  using (public.topic_is_public(id) or public.is_admin());
create policy "Admins manage topics" on public.topics for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- topic_blocks
drop policy if exists "Read published blocks" on public.topic_blocks;
drop policy if exists "Admins manage blocks"  on public.topic_blocks;
create policy "Read published blocks" on public.topic_blocks for select to authenticated
  using (public.topic_is_public(topic_id) or public.is_admin());
create policy "Admins manage blocks" on public.topic_blocks for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- user_topic_progress: own rows only; admins can read everyone's
drop policy if exists "Read own progress"    on public.user_topic_progress;
drop policy if exists "Admins read progress" on public.user_topic_progress;
drop policy if exists "Insert own progress"  on public.user_topic_progress;
drop policy if exists "Update own progress"  on public.user_topic_progress;
drop policy if exists "Delete own progress"  on public.user_topic_progress;
create policy "Read own progress" on public.user_topic_progress for select to authenticated
  using (user_id = auth.uid());
create policy "Admins read progress" on public.user_topic_progress for select to authenticated
  using (public.is_admin());
create policy "Insert own progress" on public.user_topic_progress for insert to authenticated
  with check (user_id = auth.uid() and (public.topic_is_public(topic_id) or public.is_admin()));
create policy "Update own progress" on public.user_topic_progress for update to authenticated
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "Delete own progress" on public.user_topic_progress for delete to authenticated
  using (user_id = auth.uid());

-- ---------- Table privileges (newer Supabase projects don't grant these automatically) ----------
grant select, insert, update, delete on public.modules, public.topics, public.topic_blocks, public.user_topic_progress to authenticated;
grant execute on function public.topic_is_public(uuid) to authenticated;
