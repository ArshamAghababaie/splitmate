import { createClient, getAuthUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validate";
import { NextResponse } from "next/server";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ userId: string }> },
) {
  try {
    const { userId } = await params;
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    // userId goes into a PostgREST filter string below: only allow a UUID.
    if (!isUuid(userId)) {
      return NextResponse.json({ error: "Invalid user id" }, { status: 400 });
    }

    if (userId === user.id) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    const { data, error } = await supabase
      .from("settlements")
      .select("id, amount_toman, settled_at, from_user, to_user")
      .or(
        `and(from_user.eq.${user.id},to_user.eq.${userId}),and(from_user.eq.${userId},to_user.eq.${user.id})`,
      )
      .order("settled_at", { ascending: false });

    if (error)
      return NextResponse.json({ error: error.message }, { status: 500 });

    // Every row is guaranteed to have the current user as from_user or
    // to_user by construction of the query above, satisfying the 403 rule.
    return NextResponse.json({
      settlements: (data ?? []).map((s) => ({
        id: s.id,
        amount_toman: s.amount_toman,
        settled_at: s.settled_at,
        from_user: s.from_user,
        to_user: s.to_user,
      })),
    });
  } catch (err) {
    const message =
      err instanceof Error
        ? err.message
        : "Failed to fetch settlement history";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
