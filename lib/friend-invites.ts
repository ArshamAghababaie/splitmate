import type { SupabaseClient } from "@supabase/supabase-js";

type InviteResult = { inviteUrl: string; inviteText: string };

/**
 * Returns an open invitation for a pending member, creating a fresh one if
 * none is unexpired, plus the text the user copies and sends by hand.
 * With `group` it is a group invitation (any unexpired one for that group is
 * reused, whoever created it); without, a friend invitation from `userId`.
 */
export async function getOrCreateInvite(opts: {
  supabase: SupabaseClient;
  userId: string;
  pendingMemberId: string;
  email: string;
  origin: string;
  group?: { id: string; name: string };
}): Promise<InviteResult | null> {
  const { supabase, userId, pendingMemberId, email, origin, group } = opts;

  let query = supabase
    .from("invitations")
    .select("token")
    .eq("pending_member_id", pendingMemberId)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString());
  query = group
    ? query.eq("group_id", group.id)
    : query.is("group_id", null).eq("invited_by", userId);

  const { data: existing } = await query
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = existing?.token as string | undefined;

  if (!token) {
    const { data: created, error } = await supabase
      .from("invitations")
      .insert({
        email,
        group_id: group?.id ?? null,
        pending_member_id: pendingMemberId,
        invited_by: userId,
      })
      .select("token")
      .single();
    if (error || !created) return null;
    token = created.token as string;
  }

  const inviteUrl = `${origin}/invite/${token}`;
  const inviteText = group
    ? `Hey! I've added you to "${group.name}" on SplitMate so we can track our shared expenses together.\n\nSign in here to see your balance:\n${inviteUrl}`
    : `Hey! I've added you as a friend on SplitMate so we can split expenses together.\n\nSign in here to join:\n${inviteUrl}`;
  return { inviteUrl, inviteText };
}

export function getOrCreateFriendInvite(
  supabase: SupabaseClient,
  userId: string,
  pendingMemberId: string,
  email: string,
  origin: string,
): Promise<InviteResult | null> {
  return getOrCreateInvite({ supabase, userId, pendingMemberId, email, origin });
}
