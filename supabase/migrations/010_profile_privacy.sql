-- 010: Stop every signed-in user from reading every profile and every
-- pending (not yet signed-up) email.
-- Run once in Supabase Dashboard → SQL Editor, AFTER 009 and AFTER the app
-- code that uses its functions is deployed. Safe to re-run.
--
-- A profile is visible to you if it is yours, a friend's, someone in one of
-- your groups, or someone who shares an expense or settlement you can see
-- (covers people who left a group but are still in its history, and quick
-- loans outside groups). Anyone else: only via find_profile_by_email (009).

begin;

create or replace function public.can_see_profile(_target uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    _target = auth.uid()
    or exists (
      select 1 from public.friendships f
      where f.user_id = auth.uid() and f.friend_id = _target
    )
    or exists (
      select 1
      from public.group_members mine
      join public.group_members theirs on theirs.group_id = mine.group_id
      where mine.user_id = auth.uid() and theirs.user_id = _target
    )
    or exists (
      select 1 from public.groups g
      where g.created_by = _target and public.is_group_member(g.id, auth.uid())
    )
    or exists (
      select 1 from public.expenses e
      where (
          e.paid_by = _target or e.created_by = _target
          or exists (select 1 from public.expense_splits s
                     where s.expense_id = e.id and s.user_id = _target)
        )
        and (
          e.paid_by = auth.uid() or e.created_by = auth.uid()
          or exists (select 1 from public.expense_splits s
                     where s.expense_id = e.id and s.user_id = auth.uid())
          or (e.group_id is not null and public.is_group_member(e.group_id, auth.uid()))
        )
    )
    or exists (
      select 1 from public.settlements st
      where (st.from_user = _target or st.to_user = _target or st.created_by = _target)
        and (
          st.from_user = auth.uid() or st.to_user = auth.uid() or st.created_by = auth.uid()
          or (st.group_id is not null and public.is_group_member(st.group_id, auth.uid()))
        )
    )
  );
$$;

-- A pending member is visible if you invited them, they are your pending
-- friend, they are in one of your groups, or they appear in an expense of
-- one of your groups (after being removed from it).
create or replace function public.can_see_pending_member(_pending_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select auth.uid() is not null and (
    exists (
      select 1 from public.pending_members pm
      where pm.id = _pending_id and pm.invited_by = auth.uid()
    )
    or exists (
      select 1 from public.pending_friendships pf
      where pf.pending_member_id = _pending_id and pf.user_id = auth.uid()
    )
    or exists (
      select 1 from public.group_pending_members gpm
      where gpm.pending_member_id = _pending_id
        and public.is_group_member(gpm.group_id, auth.uid())
    )
    or exists (
      select 1 from public.expenses e
      where e.group_id is not null
        and public.is_group_member(e.group_id, auth.uid())
        and (
          e.pending_paid_by = _pending_id
          or exists (select 1 from public.expense_splits s
                     where s.expense_id = e.id and s.pending_member_id = _pending_id)
        )
    )
  );
$$;

revoke all on function public.can_see_profile(uuid) from public, anon;
revoke all on function public.can_see_pending_member(uuid) from public, anon;
grant execute on function public.can_see_profile(uuid) to authenticated;
grant execute on function public.can_see_pending_member(uuid) to authenticated;

drop policy if exists "Signed-in users can view all profiles" on public.profiles;
drop policy if exists "Users can view connected profiles" on public.profiles;
create policy "Users can view connected profiles"
  on public.profiles for select
  to authenticated
  using (public.can_see_profile(id));

drop policy if exists "pending_members_select" on public.pending_members;
drop policy if exists "Users can view related pending members" on public.pending_members;
create policy "Users can view related pending members"
  on public.pending_members for select
  to authenticated
  using (public.can_see_pending_member(id));

commit;
