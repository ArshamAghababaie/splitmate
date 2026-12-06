import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string; userId: string }> };

export async function DELETE(_request: Request, { params }: RouteContext) {
  try {
    const { id: groupId, userId } = await params;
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

    if (userId === user.id) {
      return NextResponse.json(
        { error: "You cannot remove yourself from the group" },
        { status: 400 },
      );
    }

    const { data: existingMember } = await supabase
      .from("group_members")
      .select("user_id")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .single();

    if (!existingMember) {
      return NextResponse.json({ error: "Member not found" }, { status: 404 });
    }

    const { error: deleteError } = await supabase
      .from("group_members")
      .delete()
      .eq("group_id", groupId)
      .eq("user_id", userId);

    if (deleteError) {
      return NextResponse.json(
        { error: deleteError.message },
        { status: 500 },
      );
    }

    return NextResponse.json({ success: true });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to remove member";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
