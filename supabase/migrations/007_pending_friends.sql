-- 007: Pending friends
-- Run once in Supabase Dashboard → SQL Editor, after 006. Safe to re-run.
--
-- Lets a user add a friend by an email that has not signed up yet. The
-- friend is stored against a pending_members row (shared with the group
-- pending-member flow) and becomes a real friendship when that email signs
-- up. Friend invitations are invitations rows with group_id = null.

begin;

-- ------------------------------------------------------------------
-- 1. Table
-- ------------------------------------------------------------------
create table if not exists public.pending_friendships (
  user_id           uuid        not null references public.profiles(id) on delete cascade,
  pending_member_id uuid        not null references public.pending_members(id) on delete cascade,
  created_at        timestamptz not null default now(),
  primary key (user_id, pending_member_id)
);

create index if not exists idx_pending_friendships_pending
  on public.pending_friendships (pending_member_id);

alter table public.pending_friendships enable row level security;

grant select, insert, delete on public.pending_friendships to authenticated;

drop policy if exists "Users can view their own pending friends" on public.pending_friendships;
create policy "Users can view their own pending friends"
  on public.pending_friendships for select
  to authenticated
  using (user_id = auth.uid());

drop policy if exists "Users can add pending friends" on public.pending_friendships;
create policy "Users can add pending friends"
  on public.pending_friendships for insert
  to authenticated
  with check (user_id = auth.uid());

drop policy if exists "Users can remove their own pending friends" on public.pending_friendships;
create policy "Users can remove their own pending friends"
  on public.pending_friendships for delete
  to authenticated
  using (user_id = auth.uid());

-- ------------------------------------------------------------------
-- 2. A pending member that is someone's pending friend is not orphaned
-- ------------------------------------------------------------------
create or replace function public.pending_member_is_linked(_pending_member_id uuid)
returns boolean
language sql
stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_pending_members
    where pending_member_id = _pending_member_id
  ) or exists (
    select 1 from public.pending_friendships
    where pending_member_id = _pending_member_id
  );
$$;

-- ------------------------------------------------------------------
-- 3. Invitations without a group (friend invites)
-- ------------------------------------------------------------------
drop policy if exists "invitations_insert" on public.invitations;
create policy "invitations_insert"
  on public.invitations for insert
  to authenticated
  with check (
    invited_by = auth.uid()
    and (group_id is null or public.is_group_member(group_id, auth.uid()))
  );

drop policy if exists "Inviter can delete own friend invitations" on public.invitations;
create policy "Inviter can delete own friend invitations"
  on public.invitations for delete
  to authenticated
  using (group_id is null and invited_by = auth.uid());

-- ------------------------------------------------------------------
-- 4. Sign-up promotion also turns pending friendships into friendships
--    (same body as live, plus step 4b)
-- ------------------------------------------------------------------
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
declare
  v_pending_id uuid;
begin
  insert into public.profiles (id, email, full_name)
  values (
    new.id,
    coalesce(new.email, new.raw_user_meta_data ->> 'email'),
    coalesce(
      new.raw_user_meta_data ->> 'full_name',
      new.raw_user_meta_data ->> 'name',
      ''
    )
  );

  select id into v_pending_id
  from public.pending_members
  where email = coalesce(new.email, new.raw_user_meta_data ->> 'email')
  limit 1;

  if v_pending_id is not null then
    -- 1. Promote group memberships
    insert into public.group_members (group_id, user_id, joined_at)
    select group_id, new.id, now()
    from public.group_pending_members
    where pending_member_id = v_pending_id
    on conflict do nothing;

    -- 2. Promote expense splits
    update public.expense_splits
    set user_id = new.id, pending_member_id = null
    where pending_member_id = v_pending_id;

    -- 3. Promote expenses where this pending member was the payer
    update public.expenses
    set paid_by = new.id, pending_paid_by = null
    where pending_paid_by = v_pending_id;

    -- 4a. Mark invitations as accepted
    update public.invitations
    set accepted_at = now()
    where pending_member_id = v_pending_id;

    -- 4b. Promote pending friendships
    insert into public.friendships (user_id, friend_id)
    select user_id, new.id
    from public.pending_friendships
    where pending_member_id = v_pending_id
      and user_id <> new.id
    on conflict do nothing;

    -- 5. Clean up (pending_friendships cascade with pending_members)
    delete from public.group_pending_members where pending_member_id = v_pending_id;
    delete from public.pending_members where id = v_pending_id;
  end if;

  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant  execute on function public.handle_new_user() to supabase_auth_admin;
revoke execute on function public.pending_member_is_linked(uuid) from public, anon;
grant  execute on function public.pending_member_is_linked(uuid) to authenticated;

commit;
