import { createClient, getAuthUser } from "@/lib/supabase/server";
import { NextResponse } from "next/server";

type RouteContext = { params: Promise<{ id: string; userId: string }> };

export async function GET(_request: Request, { params }: RouteContext) {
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

    const { data: isMember } = await supabase.rpc("is_group_member", {
      _group_id: groupId,
      _user_id: user.id,
    });
    if (!isMember) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    }

    if (group.created_by !== user.id) {
      return NextResponse.json(
        { error: "Only the group creator can view this" },
        { status: 403 },
      );
    }

    const [{ data: splitRows }, { data: paidRows }, { data: settlementRows }] =
      await Promise.all([
        supabase
          .from("expense_splits")
          .select("amount_owed, expenses!inner(group_id)")
          .eq("user_id", userId)
          .eq("expenses.group_id", groupId),
        supabase
          .from("expenses")
          .select("amount_toman")
          .eq("group_id", groupId)
          .eq("paid_by", userId),
        supabase
          .from("settlements")
          .select("from_user, to_user, amount_toman")
          .eq("group_id", groupId)
          .or(`from_user.eq.${userId},to_user.eq.${userId}`),
      ]);

    const totalOwed = (splitRows ?? []).reduce(
      (sum, s) => sum + s.amount_owed,
      0,
    );
    const totalPaid = (paidRows ?? []).reduce(
      (sum, e) => sum + e.amount_toman,
      0,
    );
    const settlementsAdjustment = (settlementRows ?? []).reduce(
      (sum, s) =>
        sum +
        (s.from_user === userId ? s.amount_toman : 0) -
        (s.to_user === userId ? s.amount_toman : 0),
      0,
    );

    const balance = totalPaid - totalOwed + settlementsAdjustment;

    return NextResponse.json({ balance });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to calculate balance";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
