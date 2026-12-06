import { createClient, getAuthUser } from "@/lib/supabase/server";
import { getOrCreateFriendInvite } from "@/lib/friend-invites";
import { siteOrigin } from "@/lib/site-url";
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
    const user = await getAuthUser(supabase);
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

    if (email === user.email?.toLowerCase()) {
      return NextResponse.json(
        { error: "You cannot add yourself as a friend" },
        { status: 400 },
      );
    }

    const { data: targetProfile } = await supabase
      .rpc("find_profile_by_email", { _email: email })
      .maybeSingle<ProfileRow>();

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
    // pending_members.email is UNIQUE and the row may belong to another
    // user's invite, so get-or-create it through the RPC.
    const { data: pendingId, error: pendingError } = await supabase.rpc(
      "ensure_pending_member",
      { _email: email },
    );

    if (pendingError || !pendingId) {
      return NextResponse.json(
        { error: pendingError?.message ?? "Failed to create pending friend" },
        { status: 500 },
      );
    }
    const pendingMember = { id: pendingId as string };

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
      siteOrigin(request),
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
