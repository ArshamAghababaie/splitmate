import { createClient } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

// DELETE /api/friends/[id] — id is a profile id, or a pending_members id
// for a friend who has not signed up yet.
export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: friendId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data, error } = await supabase
      .from("friendships")
      .delete()
      .eq("user_id", user.id)
      .eq("friend_id", friendId)
      .select("friend_id");

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });

    if (data && data.length > 0) {
      return NextResponse.json({ success: true });
    }

    // Not a registered friend — try a pending one.
    const { data: pendingDeleted, error: pendingError } = await supabase
      .from("pending_friendships")
      .delete()
      .eq("user_id", user.id)
      .eq("pending_member_id", friendId)
      .select("pending_member_id");

    if (pendingError)
      return NextResponse.json({ error: pendingError.message }, { status: 500 });

    if (!pendingDeleted || pendingDeleted.length === 0) {
      return NextResponse.json({ error: "Friend not found" }, { status: 404 });
    }

    // Withdraw this user's friend invitations, then drop the pending member
    // if nothing else (a group or another user's pending friendship) still
    // links to it. RLS makes that last delete a no-op when it is linked.
    await supabase
      .from("invitations")
      .delete()
      .eq("invited_by", user.id)
      .eq("pending_member_id", friendId)
      .is("group_id", null);

    await supabase.from("pending_members").delete().eq("id", friendId);

    return NextResponse.json({ success: true });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to remove friend";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
