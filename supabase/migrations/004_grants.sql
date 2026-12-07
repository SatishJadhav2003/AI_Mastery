-- =====================================================================
-- Table privileges for signed-in users.
-- Newer Supabase projects do NOT auto-grant access on tables created in SQL,
-- so without this every query fails with "permission denied for table ...".
-- Row Level Security policies (001, 002) still decide WHICH rows each user can touch.
-- Anonymous (logged-out) visitors get no access at all.
-- Safe to run more than once.
-- =====================================================================

grant usage on schema public to authenticated;

-- profiles: read (RLS: own row, admins all); update only name/avatar (never is_admin)
grant select on public.profiles to authenticated;
grant update (full_name, avatar_url) on public.profiles to authenticated;

-- content: everyone signed in can read (RLS: published only, admins all);
-- writes are allowed by grant but RLS limits them to admins
grant select, insert, update, delete on public.modules      to authenticated;
grant select, insert, update, delete on public.topics       to authenticated;
grant select, insert, update, delete on public.topic_blocks to authenticated;

-- progress: RLS limits to the user's own rows
grant select, insert, update, delete on public.user_topic_progress to authenticated;

-- helper functions used inside RLS policies
grant execute on function public.is_admin()            to authenticated;
grant execute on function public.topic_is_public(uuid) to authenticated;
