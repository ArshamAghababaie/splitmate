import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string; pendingId: string }> };

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id: groupId, pendingId } = await params;
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: group, error: groupError } = await supabase
      .from("groups")
      .select("id, created_by")
      .eq("id", groupId)
      .single();

    if (groupError || !group) {
      return NextResponse.json({ error: "Group not found" }, { status: 404 });
    }

    if (group.created_by !== user.id) {
      return NextResponse.json(
        { error: "Only the group creator can remove members" },
        { status: 403 },
      );
    }

    const { data: existingLink } = await supabase
      .from("group_pending_members")
      .select("pending_member_id")
      .eq("group_id", groupId)
      .eq("pending_member_id", pendingId)
      .single();

    if (!existingLink) {
      return NextResponse.json(
        { error: "Pending member not found" },
        { status: 404 },
      );
    }

    const { data: deletedLinks, error: unlinkError } = await supabase
      .from("group_pending_members")
      .delete()
      .eq("group_id", groupId)
      .eq("pending_member_id", pendingId)
      .select("pending_member_id");

    if (unlinkError) {
      return NextResponse.json(
        { error: unlinkError.message },
        { status: 500 },
      );
    }

    // A row can exist per the check above yet still fail to delete if the
    // database's row-level security policies don't grant this user DELETE
    // permission — Postgres/PostgREST report that as 0 rows affected, not
    // an error, so it must be checked explicitly.
    if (!deletedLinks || deletedLinks.length === 0) {
      return NextResponse.json(
        {
          error:
            "Could not remove pending member — missing database permissions",
        },
        { status: 500 },
      );
    }

    // Clean up the group-scoped invitation, then the pending_members row
    // itself if it's no longer linked to any group.
    await supabase
      .from("invitations")
      .delete()
      .eq("group_id", groupId)
      .eq("pending_member_id", pendingId);

    const { data: remainingLinks } = await supabase
      .from("group_pending_members")
      .select("group_id")
      .eq("pending_member_id", pendingId)
      .limit(1);

    if (!remainingLinks || remainingLinks.length === 0) {
      await supabase.from("pending_members").delete().eq("id", pendingId);
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to remove pending member";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
