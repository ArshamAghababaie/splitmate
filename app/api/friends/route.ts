import { createClient } from "@/lib/supabase/server";
import { getOrCreateFriendInvite } from "@/lib/friend-invites";
import type { FriendProfile } from "@/types";
import { NextResponse } from "next/server";

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  avatar_color: string | null;
};

type PendingRow = { id: string; email: string };

// GET /api/friends — registered friends first (by name), then pending ones (by email)
export async function GET() {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const [friendsRes, pendingRes] = await Promise.all([
      supabase
        .from("friendships")
        .select(
          `
        friend_id,
        profiles!friendships_friend_id_fkey (
          id,
          full_name,
          email,
          avatar_color
        )
      `,
        )
        .eq("user_id", user.id),
      supabase
        .from("pending_friendships")
        .select("pending_member_id, pending_members (id, email)")
        .eq("user_id", user.id),
    ]);

    if (friendsRes.error)
      return NextResponse.json(
        { error: friendsRes.error.message },
        { status: 500 },
      );

    const friends: FriendProfile[] = (friendsRes.data ?? [])
      .map((row) => row.profiles as unknown as ProfileRow | null)
      .filter((p): p is ProfileRow => p !== null)
      .map((p) => ({
        id: p.id,
        full_name: p.full_name ?? "",
        email: p.email,
        avatar_color: p.avatar_color,
      }))
      .sort((a, b) => a.full_name.localeCompare(b.full_name));

    // If migration 007 has not been run yet the table is missing; show
    // registered friends rather than failing the whole page.
    const pending: FriendProfile[] = (pendingRes.data ?? [])
      .map((row) => row.pending_members as unknown as PendingRow | null)
      .filter((p): p is PendingRow => p !== null)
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
    const message = err instanceof Error ? err.message : "Failed to fetch friends";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

// POST /api/friends — body: { email }
// Registered email → { friend } (201)
// Unknown email    → { friend (is_pending), inviteUrl, inviteText } (201)
export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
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

    if (email === user.email?.toLowerCase()) {
      return NextResponse.json(
        { error: "You cannot add yourself as a friend" },
        { status: 400 },
      );
    }

    const { data: targetProfile } = await supabase
      .from("profiles")
      .select("id, full_name, email, avatar_color")
      .eq("email", email)
      .maybeSingle();

    // ---- Registered user ------------------------------------------------
    if (targetProfile) {
      if (targetProfile.id === user.id) {
        return NextResponse.json(
          { error: "You cannot add yourself as a friend" },
          { status: 400 },
        );
      }

      const { data: existing } = await supabase
        .from("friendships")
        .select("user_id")
        .eq("user_id", user.id)
        .eq("friend_id", targetProfile.id)
        .maybeSingle();

      if (existing) {
        return NextResponse.json(
          { error: "Already in your friends list" },
          { status: 400 },
        );
      }

      const { error: insertError } = await supabase
        .from("friendships")
        .insert({ user_id: user.id, friend_id: targetProfile.id });

      if (insertError) {
        return NextResponse.json(
          { error: insertError.message },
          { status: 500 },
        );
      }

      const friend: FriendProfile = {
        id: targetProfile.id,
        full_name: targetProfile.full_name ?? "",
        email: targetProfile.email,
        avatar_color: targetProfile.avatar_color,
      };

      return NextResponse.json({ friend }, { status: 201 });
    }

    // ---- Not signed up yet: pending friend + invite link ----------------
    await supabase
      .from("pending_members")
      .upsert(
        { email, invited_by: user.id },
        { onConflict: "email", ignoreDuplicates: true },
      );

    const { data: pendingMember } = await supabase
      .from("pending_members")
      .select("id")
      .eq("email", email)
      .maybeSingle();

    if (!pendingMember) {
      return NextResponse.json(
        { error: "Failed to create pending friend" },
        { status: 500 },
      );
    }

    const { data: alreadyPending } = await supabase
      .from("pending_friendships")
      .select("pending_member_id")
      .eq("user_id", user.id)
      .eq("pending_member_id", pendingMember.id)
      .maybeSingle();

    if (alreadyPending) {
      return NextResponse.json(
        { error: "Already in your friends list (pending)" },
        { status: 400 },
      );
    }

    const { error: pfError } = await supabase
      .from("pending_friendships")
      .insert({ user_id: user.id, pending_member_id: pendingMember.id });

    if (pfError) {
      return NextResponse.json({ error: pfError.message }, { status: 500 });
    }

    const invite = await getOrCreateFriendInvite(
      supabase,
      user.id,
      pendingMember.id,
      email,
    );

    const friend: FriendProfile = {
      id: pendingMember.id,
      full_name: email,
      email,
      avatar_color: null,
      is_pending: true,
    };

    return NextResponse.json(
      {
        friend,
        inviteUrl: invite?.inviteUrl ?? null,
        inviteText: invite?.inviteText ?? null,
      },
      { status: 201 },
    );
  } catch (err) {
    const message = err instanceof Error ? err.message : "Failed to add friend";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
