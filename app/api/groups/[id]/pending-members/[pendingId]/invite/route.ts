import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getOrCreateInvite } from "@/lib/friend-invites";
import { siteOrigin } from "@/lib/site-url";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string; pendingId: string }> };

// POST /api/groups/[id]/pending-members/[pendingId]/invite — invite text for
// a pending member of the group. Reuses an unexpired group invitation or
// creates a fresh one (they last 7 days). Any group member may ask.
export async function POST(request: Request, { params }: RouteContext) {
  try {
    const { id: groupId, pendingId } = await params;
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // RLS only returns these rows to members of the group.
    const [{ data: group }, { data: row }] = await Promise.all([
      supabase.from("groups").select("name").eq("id", groupId).maybeSingle(),
      supabase
        .from("group_pending_members")
        .select("pending_member_id, pending_members (email)")
        .eq("group_id", groupId)
        .eq("pending_member_id", pendingId)
        .maybeSingle(),
    ]);

    const email = (row?.pending_members as unknown as { email: string } | null)
      ?.email;

    if (!group || !row || !email) {
      return NextResponse.json(
        { error: "Pending member not found" },
        { status: 404 },
      );
    }

    const invite = await getOrCreateInvite({
      supabase,
      userId: user.id,
      pendingMemberId: pendingId,
      email,
      origin: siteOrigin(request),
      group: { id: groupId, name: group.name as string },
    });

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
