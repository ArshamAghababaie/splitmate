-- 011: Settlements may only be recorded between people who actually share
-- the group (or, outside groups, who are connected).
-- Run once in Supabase Dashboard → SQL Editor, after 010. Safe to re-run.
-- Only tightens the INSERT policy; every settlement the app's UI records
-- still passes.
--
-- Before: any signed-in user could insert a settlement into ANY group (even
-- one they are not in) with ANY counterparty, as long as they were one side.

begin;

-- Is _user part of _group: a current member, or someone in its history
-- (left the group but still in its expenses or settlements, e.g. with an
-- open debt).
create or replace function public.is_group_participant(_group_id uuid, _user_id uuid)
returns boolean
language sql
stable
security definer set search_path = ''
as $$
  select public.is_group_member(_group_id, _user_id)
    or exists (
      select 1 from public.expenses e
      where e.group_id = _group_id
        and (
          e.paid_by = _user_id
          or exists (select 1 from public.expense_splits s
                     where s.expense_id = e.id and s.user_id = _user_id)
        )
    )
    or exists (
      select 1 from public.settlements st
      where st.group_id = _group_id
        and (st.from_user = _user_id or st.to_user = _user_id)
    );
$$;

revoke all on function public.is_group_participant(uuid, uuid) from public, anon;
grant execute on function public.is_group_participant(uuid, uuid) to authenticated;

drop policy if exists "Creator can insert settlements" on public.settlements;
drop policy if exists "Participants can record settlements" on public.settlements;
create policy "Participants can record settlements"
  on public.settlements for insert
  to authenticated
  with check (
    created_by = auth.uid()
    and (from_user = auth.uid() or to_user = auth.uid())
    and from_user <> to_user
    and amount_toman > 0
    and (
      case
        when group_id is null then
          -- Personal settlement: the other person must be someone you know.
          public.can_see_profile(
            case when from_user = auth.uid() then to_user else from_user end
          )
        else
          public.is_group_member(group_id, auth.uid())
          and public.is_group_participant(
            group_id,
            case when from_user = auth.uid() then to_user else from_user end
          )
      end
    )
  );

commit;
