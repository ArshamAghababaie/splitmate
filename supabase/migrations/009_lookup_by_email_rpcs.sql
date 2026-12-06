-- 009: Look-ups by email that keep working once profiles/pending_members
-- are no longer readable by every signed-in user (see 010).
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
-- Changes no existing behaviour: it only adds two functions.

begin;

-- Exact (case-insensitive) email → profile. Lets you add someone you know
-- the full email of, without being able to list or partially search users.
create or replace function public.find_profile_by_email(_email text)
returns table (id uuid, full_name text, email text, avatar_color text)
language plpgsql
stable
security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  return query
    select p.id, p.full_name, p.email, p.avatar_color
    from public.profiles p
    where lower(p.email) = lower(trim(_email))
    limit 1;
end;
$$;

-- Returns the pending_members id for an email, creating the row if needed.
-- pending_members.email is UNIQUE, so another user may already own the row.
create or replace function public.ensure_pending_member(_email text)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_email text := lower(trim(_email));
  v_id    uuid;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if v_email is null or v_email !~ '^[^\s@]+@[^\s@]+\.[^\s@]+$' then
    raise exception 'Invalid email';
  end if;

  insert into public.pending_members (email, invited_by)
  values (v_email, auth.uid())
  on conflict (email) do nothing;

  select id into v_id from public.pending_members where email = v_email;
  return v_id;
end;
$$;

revoke all on function public.find_profile_by_email(text) from public, anon;
revoke all on function public.ensure_pending_member(text) from public, anon;
grant execute on function public.find_profile_by_email(text) to authenticated;
grant execute on function public.ensure_pending_member(text) to authenticated;

commit;
