-- =====================================================================
-- Per-learner module access.
-- * Publishing a module makes it available — learners only see it once they have access.
-- * Admin grants/revokes access per learner (Admin → Users).
-- * When a learner completes every published topic in a module, the NEXT published
--   module (by order) is unlocked for them automatically.
-- Run once in Supabase → SQL Editor. Requires 001–007.
-- =====================================================================

create table if not exists public.user_module_access (
  user_id    uuid not null references public.profiles (id) on delete cascade,
  module_id  uuid not null references public.modules (id) on delete cascade,
  source     text not null default 'manual' check (source in ('manual', 'auto')),
  granted_by uuid references public.profiles (id) on delete set null,
  granted_at timestamptz not null default now(),
  primary key (user_id, module_id)
);
create index if not exists user_module_access_module_idx on public.user_module_access (module_id);

-- ---------- Helpers ----------
create or replace function public.has_module_access(p_module uuid, p_user uuid default auth.uid())
returns boolean language sql security definer set search_path = public stable as $$
  select exists (select 1 from public.user_module_access a where a.module_id = p_module and a.user_id = p_user);
$$;

-- "Public" now means: published AND the current learner has access to its module.
create or replace function public.topic_is_public(p_topic_id uuid)
returns boolean language sql security definer set search_path = public stable as $$
  select exists (
    select 1 from public.topics t
    join public.modules m on m.id = t.module_id
    where t.id = p_topic_id and t.is_published and m.is_published
      and exists (select 1 from public.user_module_access a where a.module_id = m.id and a.user_id = auth.uid())
  );
$$;

-- Published modules the learner can't open yet (shown as "locked" teasers — titles only).
create or replace function public.my_locked_modules()
returns table (id uuid, title text, description text, sort_order int, topic_count int)
language sql security definer set search_path = public stable as $$
  select m.id, m.title, m.description, m.sort_order,
         (select count(*)::int from public.topics t where t.module_id = m.id and t.is_published)
  from public.modules m
  where m.is_published and not public.is_admin()
    and not exists (select 1 from public.user_module_access a where a.module_id = m.id and a.user_id = auth.uid())
  order by m.sort_order, m.created_at;
$$;

-- ---------- Learners only see modules they have access to ----------
drop policy if exists "Read published modules" on public.modules;
create policy "Read published modules" on public.modules for select to authenticated
  using ((is_published and public.has_module_access(id) and not public.has_pending_test()) or public.is_admin());
-- topics / topic_blocks / interview_questions policies already go through topic_is_public() / question_is_public().

-- ---------- Auto-unlock the next module when one is fully completed ----------
create or replace function public.auto_unlock_next_module()
returns trigger language plpgsql security definer set search_path = public as $$
declare
  v_module uuid; v_order int; v_created timestamptz; v_total int; v_done int; v_next uuid;
begin
  if new.completed_at is null then return new; end if;

  select m.id, m.sort_order, m.created_at into v_module, v_order, v_created
    from public.topics t join public.modules m on m.id = t.module_id where t.id = new.topic_id;
  if v_module is null or not public.has_module_access(v_module, new.user_id) then return new; end if;

  select count(*) into v_total from public.topics where module_id = v_module and is_published;
  select count(*) into v_done
    from public.topics t
    join public.user_topic_progress p on p.topic_id = t.id and p.user_id = new.user_id and p.completed_at is not null
   where t.module_id = v_module and t.is_published;
  if v_total = 0 or v_done < v_total then return new; end if;

  select m.id into v_next from public.modules m
   where m.is_published and (m.sort_order, m.created_at) > (v_order, v_created)
     and not exists (select 1 from public.user_module_access a where a.module_id = m.id and a.user_id = new.user_id)
   order by m.sort_order, m.created_at limit 1;

  if v_next is not null then
    insert into public.user_module_access (user_id, module_id, source) values (new.user_id, v_next, 'auto')
    on conflict do nothing;
  end if;
  return new;
end;
$$;

drop trigger if exists auto_unlock_next_module on public.user_topic_progress;
create trigger auto_unlock_next_module
  after insert or update of completed_at on public.user_topic_progress
  for each row execute function public.auto_unlock_next_module();

-- ---------- RLS ----------
alter table public.user_module_access enable row level security;
drop policy if exists "Read own module access" on public.user_module_access;
drop policy if exists "Admins manage module access" on public.user_module_access;
create policy "Read own module access" on public.user_module_access for select to authenticated
  using (user_id = auth.uid());
create policy "Admins manage module access" on public.user_module_access for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

grant select, insert, update, delete on public.user_module_access to authenticated;
grant execute on function public.has_module_access(uuid, uuid) to authenticated;
grant execute on function public.my_locked_modules()          to authenticated;

-- ---------- Keep current learners' access as it was ----------
-- Everyone who could see a published module before this change keeps it (admin can revoke later).
insert into public.user_module_access (user_id, module_id, source)
select p.id, m.id, 'manual'
from public.profiles p cross join public.modules m
where not p.is_admin and m.is_published
on conflict do nothing;
