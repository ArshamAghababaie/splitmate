import { createClient } from "@/lib/supabase/server";
import type { FriendProfile } from "@/types";
import { NextResponse } from "next/server";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: groupId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberCheck } = await supabase.rpc("is_group_member", {
      _group_id: groupId,
      _user_id: user.id,
    });
    if (!memberCheck) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data: friendshipRows, error: friendshipError } = await supabase
      .from("friendships")
      .select("friend_id")
      .eq("user_id", user.id);

    if (friendshipError)
      return NextResponse.json(
        { error: friendshipError.message },
        { status: 500 },
      );

    const friendIds = (friendshipRows ?? []).map((r) => r.friend_id);

    const { data: pendingFriendRows } = await supabase
      .from("pending_friendships")
      .select("pending_members (id, email)")
      .eq("user_id", user.id);
    const pendingFriends = (pendingFriendRows ?? [])
      .map((r) => r.pending_members as unknown as { id: string; email: string } | null)
      .filter((p): p is { id: string; email: string } => p !== null);

    if (friendIds.length === 0 && pendingFriends.length === 0) {
      return NextResponse.json({ friends: [] });
    }

    const { data: profileRows, error: profileError } = await supabase
      .from("profiles")
      .select("id, full_name, email, avatar_color")
      .in("id", friendIds);

    if (profileError)
      return NextResponse.json(
        { error: profileError.message },
        { status: 500 },
      );

    const { data: memberRows } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId);

    const { data: pendingRows } = await supabase
      .from("pending_members")
      .select("email, group_pending_members!inner(group_id)")
      .eq("group_pending_members.group_id", groupId);

    const groupMemberIds = new Set((memberRows ?? []).map((r) => r.user_id));
    const pendingEmails = new Set((pendingRows ?? []).map((r) => r.email));

    const friends: FriendProfile[] = (profileRows ?? [])
      .filter((p) => !groupMemberIds.has(p.id) && !pendingEmails.has(p.email))
      .map((p) => ({
        id: p.id,
        full_name: p.full_name ?? "",
        email: p.email,
        avatar_color: p.avatar_color,
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    const pending: FriendProfile[] = pendingFriends
      .filter((p) => !pendingEmails.has(p.email))
      .map((p) => ({
        id: p.id,
        full_name: p.email,
        email: p.email,
        avatar_color: null,
        is_pending: true,
      }))
      .sort((a, b) => a.email.localeCompare(b.email));

    return NextResponse.json({ friends: [...friends, ...pending] });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to fetch friends to add";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
