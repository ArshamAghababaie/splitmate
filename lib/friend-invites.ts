import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Returns an open friend invitation (group_id = null) from `userId` to the
 * pending member, creating a fresh one if none is unexpired, plus the text
 * the user copies and sends by hand.
 */
export async function getOrCreateFriendInvite(
  supabase: SupabaseClient,
  userId: string,
  pendingMemberId: string,
  email: string,
): Promise<{ inviteUrl: string; inviteText: string } | null> {
  const { data: existing } = await supabase
    .from("invitations")
    .select("token")
    .eq("invited_by", userId)
    .eq("pending_member_id", pendingMemberId)
    .is("group_id", null)
    .is("accepted_at", null)
    .gt("expires_at", new Date().toISOString())
    .order("created_at", { ascending: false })
    .limit(1)
    .maybeSingle();

  let token = existing?.token as string | undefined;

  if (!token) {
    const { data: created, error } = await supabase
      .from("invitations")
      .insert({
        email,
        group_id: null,
        pending_member_id: pendingMemberId,
        invited_by: userId,
      })
      .select("token")
      .single();
    if (error || !created) return null;
    token = created.token as string;
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "";
  const inviteUrl = `${siteUrl}/invite/${token}`;
  const inviteText = `Hey! I've added you as a friend on SplitMate so we can split expenses together.\n\nSign in here to join:\n${inviteUrl}`;
  return { inviteUrl, inviteText };
}
