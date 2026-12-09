-- 011: voice answers — per-learner daily usage for speech-to-text (Grok STT).
-- Written only by the voice-transcribe Edge Function (service role). Re-runnable.

create table if not exists public.voice_usage (
  user_id uuid not null references public.profiles(id) on delete cascade,
  day     date not null,
  count   int  not null default 0,
  seconds numeric not null default 0,
  primary key (user_id, day)
);

alter table public.voice_usage enable row level security;

drop policy if exists "Read own voice usage" on public.voice_usage;
create policy "Read own voice usage" on public.voice_usage for select to authenticated
  using (user_id = auth.uid() or public.is_admin());

-- Reserve one transcription; false when the daily limit is reached.
create or replace function public.consume_voice_quota(p_user_id uuid, p_limit int)
returns boolean language plpgsql security definer set search_path = public as $$
declare used int;
begin
  insert into public.voice_usage (user_id, day, count) values (p_user_id, public.today_ist(), 1)
  on conflict (user_id, day) do update set count = voice_usage.count + 1
  returning count into used;
  if used > p_limit then
    update public.voice_usage set count = count - 1 where user_id = p_user_id and day = public.today_ist();
    return false;
  end if;
  return true;
end;
$$;

-- Give the reservation back (transcription failed) or record audio length.
create or replace function public.finish_voice_usage(p_user_id uuid, p_ok boolean, p_seconds numeric)
returns void language plpgsql security definer set search_path = public as $$
begin
  if p_ok then
    update public.voice_usage set seconds = seconds + coalesce(p_seconds, 0)
     where user_id = p_user_id and day = public.today_ist();
  else
    update public.voice_usage set count = greatest(count - 1, 0)
     where user_id = p_user_id and day = public.today_ist();
  end if;
end;
$$;

grant select on public.voice_usage to authenticated;
grant select, insert, update, delete on public.voice_usage to service_role;
revoke execute on function public.consume_voice_quota(uuid, int) from public, anon, authenticated;
revoke execute on function public.finish_voice_usage(uuid, boolean, numeric) from public, anon, authenticated;
grant  execute on function public.consume_voice_quota(uuid, int) to service_role;
grant  execute on function public.finish_voice_usage(uuid, boolean, numeric) to service_role;
