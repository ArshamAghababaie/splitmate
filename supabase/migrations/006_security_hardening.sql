-- 006: Security hardening
-- Run once in Supabase Dashboard → SQL Editor. Safe to re-run.
--
-- Fixes, based on a snapshot of the live database (2026-12-06):
--   1. RPCs were executable by `anon` and trusted the caller-supplied user id.
--   2. Any user could add themselves to any group.
--   3. Anyone (even signed out) could read every invitation.
--   4. Any signed-in user could delete any pending member.
--   5. Group creators could not actually remove members (no DELETE policy),
--      and non-creator members could not add registered users.
--   6. Expense updates and group/invitation inserts lacked membership checks.

begin;

-- ------------------------------------------------------------------
-- 1a. create_expense_with_splits: verify caller, group, payer, splits
-- ------------------------------------------------------------------
create or replace function public.create_expense_with_splits(
  p_group_id        uuid,
  p_category_id     uuid,
  p_amount_toman    integer,
  p_description     text,
  p_expense_date    date,
  p_created_by      uuid,
  p_splits          jsonb,
  p_paid_by         uuid default null,
  p_pending_paid_by uuid default null
)
returns uuid
language plpgsql
security definer set search_path = ''
as $$
declare
  v_uid        uuid := auth.uid();
  v_expense_id uuid;
  v_split      jsonb;
  v_user_id    uuid;
  v_pending_id uuid;
  v_amount     integer;
  v_sum        bigint := 0;
  v_involved   boolean := false;
begin
  if v_uid is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if p_created_by is distinct from v_uid then
    raise exception 'created_by must be the current user' using errcode = '42501';
  end if;

  if num_nonnulls(p_paid_by, p_pending_paid_by) <> 1 then
    raise exception 'Exactly one of p_paid_by or p_pending_paid_by must be provided';
  end if;

  if p_amount_toman is null or p_amount_toman <= 0 then
    raise exception 'Amount must be a positive integer';
  end if;

  if p_splits is null or jsonb_typeof(p_splits) <> 'array' or jsonb_array_length(p_splits) = 0 then
    raise exception 'Splits must be a non-empty array';
  end if;

  if p_group_id is not null then
    if not public.is_group_member(p_group_id, v_uid) then
      raise exception 'Not a member of this group' using errcode = '42501';
    end if;

    if p_paid_by is not null and not public.is_group_member(p_group_id, p_paid_by) then
      raise exception 'Payer is not a member of this group';
    end if;

    if p_pending_paid_by is not null and not exists (
      select 1 from public.group_pending_members
      where group_id = p_group_id and pending_member_id = p_pending_paid_by
    ) then
      raise exception 'Pending payer is not in this group';
    end if;
  else
    -- Personal expense: no pending members, and the caller must take part.
    if p_pending_paid_by is not null then
      raise exception 'Pending members can only be used inside a group';
    end if;
    v_involved := (p_paid_by = v_uid);
  end if;

  -- Validate every split before writing anything.
  for v_split in select * from jsonb_array_elements(p_splits)
  loop
    v_pending_id := nullif(v_split ->> 'pendingMemberId', '')::uuid;
    v_user_id    := nullif(v_split ->> 'userId', '')::uuid;
    v_amount     := (v_split ->> 'amountOwed')::integer;

    if v_amount is null or v_amount < 0 then
      raise exception 'Split amounts must be non-negative integers';
    end if;
    v_sum := v_sum + v_amount;

    if v_pending_id is not null then
      if p_group_id is null or not exists (
        select 1 from public.group_pending_members
        where group_id = p_group_id and pending_member_id = v_pending_id
      ) then
        raise exception 'Split pending member is not in this group';
      end if;
    elsif v_user_id is null then
      raise exception 'Each split needs a userId or pendingMemberId';
    elsif p_group_id is not null then
      if not public.is_group_member(p_group_id, v_user_id) then
        raise exception 'Split user is not a member of this group';
      end if;
    elsif v_user_id = v_uid then
      v_involved := true;
    end if;
  end loop;

  if v_sum <> p_amount_toman then
    raise exception 'Sum of splits (%) does not equal amount (%)', v_sum, p_amount_toman;
  end if;

  if p_group_id is null and not v_involved then
    raise exception 'You must be the payer or part of the split' using errcode = '42501';
  end if;

  insert into public.expenses (
    group_id, paid_by, pending_paid_by, category_id, amount_toman,
    description, expense_date, created_by
  ) values (
    p_group_id, p_paid_by, p_pending_paid_by, p_category_id, p_amount_toman,
    p_description, p_expense_date, v_uid
  )
  returning id into v_expense_id;

  for v_split in select * from jsonb_array_elements(p_splits)
  loop
    v_pending_id := nullif(v_split ->> 'pendingMemberId', '')::uuid;
    if v_pending_id is not null then
      insert into public.expense_splits (expense_id, pending_member_id, amount_owed)
      values (v_expense_id, v_pending_id, (v_split ->> 'amountOwed')::integer);
    else
      insert into public.expense_splits (expense_id, user_id, amount_owed)
      values (v_expense_id, (v_split ->> 'userId')::uuid, (v_split ->> 'amountOwed')::integer);
    end if;
  end loop;

  return v_expense_id;
end;
$$;

-- ------------------------------------------------------------------
-- 1b. create_group_with_member: creator must be the caller
-- ------------------------------------------------------------------
create or replace function public.create_group_with_member(group_name text, creator_id uuid)
returns json
language plpgsql
security definer set search_path = ''
as $$
declare
  new_group public.groups;
begin
  if auth.uid() is null then
    raise exception 'Not authenticated' using errcode = '42501';
  end if;

  if creator_id is distinct from auth.uid() then
    raise exception 'creator_id must be the current user' using errcode = '42501';
  end if;

  if group_name is null or length(trim(group_name)) = 0 or length(trim(group_name)) > 50 then
    raise exception 'Invalid group name';
  end if;

  insert into public.groups (name, created_by)
  values (trim(group_name), auth.uid())
  returning * into new_group;

  insert into public.group_members (group_id, user_id)
  values (new_group.id, auth.uid());

  return row_to_json(new_group);
end;
$$;

-- ------------------------------------------------------------------
-- 1c. Helper: is a pending member still linked to any group?
--     SECURITY DEFINER so it sees links in groups the caller is not in.
-- ------------------------------------------------------------------
create or replace function public.pending_member_is_linked(_pending_member_id uuid)
returns boolean
language sql
stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.group_pending_members
    where pending_member_id = _pending_member_id
  );
$$;

-- ------------------------------------------------------------------
-- 1d. Function execute privileges
--     Postgres grants EXECUTE to PUBLIC by default and Supabase also grants
--     it to anon; take both away and give it back to signed-in users only.
--     is_group_member stays callable by anon because RLS policies on
--     anon-visible tables evaluate it.
-- ------------------------------------------------------------------
revoke execute on function public.create_expense_with_splits(uuid, uuid, integer, text, date, uuid, jsonb, uuid, uuid) from public, anon;
grant  execute on function public.create_expense_with_splits(uuid, uuid, integer, text, date, uuid, jsonb, uuid, uuid) to authenticated;

revoke execute on function public.create_group_with_member(text, uuid) from public, anon;
grant  execute on function public.create_group_with_member(text, uuid) to authenticated;

revoke execute on function public.pending_member_is_linked(uuid) from public, anon;
grant  execute on function public.pending_member_is_linked(uuid) to authenticated;

-- Trigger function: fires from auth.users regardless; nobody should call it directly.
revoke execute on function public.handle_new_user() from public, anon, authenticated;
grant  execute on function public.handle_new_user() to supabase_auth_admin;

-- ------------------------------------------------------------------
-- 2 + 5. group_members
-- ------------------------------------------------------------------
drop policy if exists "User can add themselves to a group" on public.group_members;

drop policy if exists "Group members can add members" on public.group_members;
create policy "Group members can add members"
  on public.group_members for insert
  to authenticated
  with check (public.is_group_member(group_id, auth.uid()));

drop policy if exists "Group creator can remove members" on public.group_members;
create policy "Group creator can remove members"
  on public.group_members for delete
  to authenticated
  using (
    exists (
      select 1 from public.groups g
      where g.id = group_members.group_id and g.created_by = auth.uid()
    )
  );

-- ------------------------------------------------------------------
-- 3. invitations: no anonymous reads (the invite page reads server-side)
-- ------------------------------------------------------------------
drop policy if exists "invitations_public_read" on public.invitations;

drop policy if exists "invitations_insert" on public.invitations;
create policy "invitations_insert"
  on public.invitations for insert
  to authenticated
  with check (
    invited_by = auth.uid()
    and public.is_group_member(group_id, auth.uid())
  );

-- ------------------------------------------------------------------
-- 4. pending_members: only delete once no group links remain
--    (expense_splits / expenses FKs already block deleting one that is
--    still referenced by an expense)
-- ------------------------------------------------------------------
drop policy if exists "Signed-in users can delete pending members" on public.pending_members;
drop policy if exists "Signed-in users can delete orphaned pending members" on public.pending_members;
create policy "Signed-in users can delete orphaned pending members"
  on public.pending_members for delete
  to authenticated
  using (not public.pending_member_is_linked(id));

-- ------------------------------------------------------------------
-- 6. groups / expenses
-- ------------------------------------------------------------------
drop policy if exists "Any signed-in user can create a group" on public.groups;
create policy "Any signed-in user can create a group"
  on public.groups for insert
  to authenticated
  with check (created_by = auth.uid());

drop policy if exists "Creator can update expense" on public.expenses;
create policy "Creator can update expense"
  on public.expenses for update
  to authenticated
  using (created_by = auth.uid())
  with check (
    created_by = auth.uid()
    and (group_id is null or public.is_group_member(group_id, auth.uid()))
  );

commit;
