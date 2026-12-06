import { createClient, getAuthUser } from "@/lib/supabase/server";
import { isUuid } from "@/lib/validate";
import { NextResponse } from "next/server";

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const body = await request.json();
    const { groupId, fromUser, toUser, amountToman } = body;

    if (
      !isUuid(fromUser) ||
      !isUuid(toUser) ||
      (groupId != null && !isUuid(groupId))
    ) {
      return NextResponse.json(
        { error: "fromUser, toUser and groupId must be valid ids" },
        { status: 400 },
      );
    }

    if (fromUser === toUser) {
      return NextResponse.json(
        { error: "fromUser and toUser must differ" },
        { status: 400 },
      );
    }

    if (
      typeof amountToman !== "number" ||
      amountToman <= 0 ||
      !Number.isInteger(amountToman)
    ) {
      return NextResponse.json(
        { error: "amountToman must be a positive integer" },
        { status: 400 },
      );
    }

    if (user.id !== fromUser && user.id !== toUser) {
      return NextResponse.json(
        { error: "You must be either the sender or receiver" },
        { status: 403 },
      );
    }

    const { data: settlement, error } = await supabase
      .from("settlements")
      .insert({
        group_id: groupId ?? null,
        from_user: fromUser,
        to_user: toUser,
        amount_toman: amountToman,
        created_by: user.id,
      })
      .select()
      .single();

    if (error) {
      // RLS (migration 011) rejects a counterparty outside the group, or
      // someone you are not connected to for a personal settlement.
      if (error.code === "42501")
        return NextResponse.json(
          { error: "You can only settle with someone in this group" },
          { status: 403 },
        );
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(settlement, { status: 201 });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to create settlement";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
