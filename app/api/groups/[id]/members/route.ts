import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NextResponse } from "next/server";
import { siteOrigin } from "@/lib/site-url";
import { getOrCreateInvite } from "@/lib/friend-invites";

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  avatar_color: string | null;
};

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const { id: groupId } = await params;
    const supabase = await createClient();

    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const email =
      typeof body.email === "string" ? body.email.trim().toLowerCase() : "";

    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "A valid email is required" },
        { status: 400 },
      );
    }

    // Confirm current user is a group member
    const { data: memberCheck } = await supabase.rpc("is_group_member", {
      _group_id: groupId,
      _user_id: user.id,
    });
    if (!memberCheck) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    // Fetch group name for invite text
    const { data: group } = await supabase
      .from("groups")
      .select("name")
      .eq("id", groupId)
      .single();
    const groupName = group?.name ?? "the group";

    // CASE A: email is already registered
    const { data: profile } = await supabase
      .rpc("find_profile_by_email", { _email: email })
      .maybeSingle<ProfileRow>();

    if (profile) {
      // Check not already a member
      const { data: existing } = await supabase
        .from("group_members")
        .select("user_id")
        .eq("group_id", groupId)
        .eq("user_id", profile.id)
        .single();

      if (existing) {
        return NextResponse.json(
          { error: "Already a member" },
          { status: 400 },
        );
      }

      const { error: insertError } = await supabase
        .from("group_members")
        .insert({ group_id: groupId, user_id: profile.id });

      if (insertError) {
        return NextResponse.json(
          { error: insertError.message },
          { status: 500 },
        );
      }

      // Adding someone to a group also makes them your friend (the
      // friendships_mutual trigger adds the other side). Best effort.
      if (profile.id !== user.id) {
        const { error: friendError } = await supabase
          .from("friendships")
          .upsert(
            { user_id: user.id, friend_id: profile.id },
            { onConflict: "user_id,friend_id", ignoreDuplicates: true },
          );
        if (friendError)
          console.error("[members] friendship upsert failed:", friendError);
      }

      return NextResponse.json(
        {
          status: "added",
          member: {
            id: profile.id,
            fullName: profile.full_name ?? null,
            email: profile.email,
            avatarColor: profile.avatar_color,
          },
        },
        { status: 201 },
      );
    }

    // CASE B: email not yet registered.
    // pending_members.email is UNIQUE and the row may belong to another
    // user's invite, so get-or-create it through the RPC.
    const { data: pendingId, error: pendingError } = await supabase.rpc(
      "ensure_pending_member",
      { _email: email },
    );

    if (pendingError || !pendingId) {
      return NextResponse.json(
        { error: pendingError?.message ?? "Failed to create pending member" },
        { status: 500 },
      );
    }
    const pendingMember = { id: pendingId as string };

    const { data: alreadyInGroup } = await supabase
      .from("group_pending_members")
      .select("pending_member_id")
      .eq("group_id", groupId)
      .eq("pending_member_id", pendingMember.id)
      .maybeSingle();

    if (alreadyInGroup) {
      return NextResponse.json({ error: "Already invited" }, { status: 400 });
    }

    // Insert into group_pending_members
    const { error: gpmError } = await supabase
      .from("group_pending_members")
      .insert({
        group_id: groupId,
        pending_member_id: pendingMember.id,
        invited_by: user.id,
      });

    if (gpmError) {
      return NextResponse.json({ error: gpmError.message }, { status: 500 });
    }

    // Also a pending friend: becomes a real friendship on sign-up.
    const { error: pfError } = await supabase
      .from("pending_friendships")
      .upsert(
        { user_id: user.id, pending_member_id: pendingMember.id },
        { onConflict: "user_id,pending_member_id", ignoreDuplicates: true },
      );
    if (pfError)
      console.error("[members] pending friendship upsert failed:", pfError);

    const invite = await getOrCreateInvite({
      supabase,
      userId: user.id,
      pendingMemberId: pendingMember.id,
      email,
      origin: siteOrigin(request),
      group: { id: groupId, name: groupName },
    });

    if (!invite) {
      return NextResponse.json(
        { error: "Failed to create invitation" },
        { status: 500 },
      );
    }

    return NextResponse.json({
      status: "pending",
      pendingMember: { id: pendingMember.id, email },
      inviteUrl: invite.inviteUrl,
      inviteText: invite.inviteText,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add member";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
