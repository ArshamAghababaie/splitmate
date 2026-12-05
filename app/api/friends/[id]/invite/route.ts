import { createClient } from "@/lib/supabase/server";
import { getOrCreateFriendInvite } from "@/lib/friend-invites";
import { NextResponse } from "next/server";

// POST /api/friends/[id]/invite — invite text for a pending friend.
// Reuses an unexpired invitation or creates a fresh one (they last 7 days).
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: pendingMemberId } = await params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: row } = await supabase
      .from("pending_friendships")
      .select("pending_member_id, pending_members (email)")
      .eq("user_id", user.id)
      .eq("pending_member_id", pendingMemberId)
      .maybeSingle();

    const email = (row?.pending_members as unknown as { email: string } | null)
      ?.email;

    if (!row || !email) {
      return NextResponse.json({ error: "Pending friend not found" }, { status: 404 });
    }

    const invite = await getOrCreateFriendInvite(
      supabase,
      user.id,
      pendingMemberId,
      email,
    );

    if (!invite) {
      return NextResponse.json(
        { error: "Failed to create invitation" },
        { status: 500 },
      );
    }

    return NextResponse.json(invite);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to get invite";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
