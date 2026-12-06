import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type ProfileRow = {
  id: string;
  full_name: string | null;
  email: string;
  avatar_color: string | null;
};

const PROFILE_COLUMNS = "id, full_name, email, avatar_color";
const MAX_RESULTS = 10;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// GET /api/users/search?q=
// Partial matches (name or email) only among people the caller already knows:
// friends and members of the caller's groups. Anyone else is found only by
// typing their full email address, so the endpoint can't be used to list
// every user of the app. Matching happens here, not in a PostgREST filter, so
// the query text is never interpolated into a filter string.
export async function GET(request: Request) {
  try {
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { searchParams } = new URL(request.url);
    const q = (searchParams.get("q") ?? "").trim().slice(0, 100);
    if (q.length < 2) return NextResponse.json([]);
    const needle = q.toLowerCase();

    const [friendsRes, myGroupsRes] = await Promise.all([
      supabase.from("friendships").select("friend_id").eq("user_id", user.id),
      supabase.from("group_members").select("group_id").eq("user_id", user.id),
    ]);
    if (friendsRes.error)
      return NextResponse.json({ error: friendsRes.error.message }, { status: 500 });
    if (myGroupsRes.error)
      return NextResponse.json({ error: myGroupsRes.error.message }, { status: 500 });

    const connectionIds = new Set<string>(
      (friendsRes.data ?? []).map((r) => r.friend_id as string),
    );
    const groupIds = (myGroupsRes.data ?? []).map((r) => r.group_id as string);
    if (groupIds.length > 0) {
      const { data, error } = await supabase
        .from("group_members")
        .select("user_id")
        .in("group_id", groupIds);
      if (error)
        return NextResponse.json({ error: error.message }, { status: 500 });
      for (const r of data ?? []) connectionIds.add(r.user_id as string);
    }
    connectionIds.delete(user.id);

    const results: ProfileRow[] = [];
    if (connectionIds.size > 0) {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .in("id", [...connectionIds]);
      if (error)
        return NextResponse.json({ error: error.message }, { status: 500 });
      for (const p of (data ?? []) as ProfileRow[]) {
        const name = (p.full_name ?? "").toLowerCase();
        if (name.includes(needle) || p.email.toLowerCase().includes(needle))
          results.push(p);
      }
      results.sort((a, b) =>
        (a.full_name ?? "").localeCompare(b.full_name ?? ""),
      );
    }

    // Exact email lookup for someone not yet connected.
    if (EMAIL_RE.test(q) && !results.some((p) => p.email.toLowerCase() === needle)) {
      const { data, error } = await supabase
        .from("profiles")
        .select(PROFILE_COLUMNS)
        .eq("email", needle)
        .neq("id", user.id)
        .maybeSingle();
      if (error)
        return NextResponse.json({ error: error.message }, { status: 500 });
      if (data) results.unshift(data as ProfileRow);
    }

    return NextResponse.json(results.slice(0, MAX_RESULTS));
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to search users";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
