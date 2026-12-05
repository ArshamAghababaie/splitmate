-- 008: Mutual friendships
-- Run once in Supabase Dashboard → SQL Editor, after 007. Safe to re-run.
--
-- Friendship rows stay directional (user_id → friend_id) so existing queries
-- keep working, but a trigger keeps them symmetric: adding A→B also adds
-- B→A, and removing either side removes both. This also covers pending
-- friends promoted on sign-up (handle_new_user inserts A→new, the trigger
-- adds new→A).

begin;

create or replace function public.sync_mutual_friendship()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  -- No depth guard: this also has to run when handle_new_user (itself a
  -- trigger) inserts the friendship. The recursion ends by itself: the
  -- mirrored insert hits ON CONFLICT DO NOTHING (no row → no trigger), and
  -- the mirrored delete finds the original row already gone.
  if tg_op = 'INSERT' then
    insert into public.friendships (user_id, friend_id)
    values (new.friend_id, new.user_id)
    on conflict do nothing;
  elsif tg_op = 'DELETE' then
    delete from public.friendships
    where user_id = old.friend_id and friend_id = old.user_id;
  end if;

  return null;
end;
$$;

revoke execute on function public.sync_mutual_friendship() from public, anon, authenticated;

drop trigger if exists friendships_mutual on public.friendships;
create trigger friendships_mutual
  after insert or delete on public.friendships
  for each row execute function public.sync_mutual_friendship();

-- Backfill: make every existing one-way friendship mutual.
insert into public.friendships (user_id, friend_id)
select f.friend_id, f.user_id
from public.friendships f
on conflict do nothing;

commit;
