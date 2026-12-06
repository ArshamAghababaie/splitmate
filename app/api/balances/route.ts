import {
  calculatePairwiseGroupDebts,
  calculateSimplifiedGroupDebts,
} from "@/lib/balance";
import { createClient, getAuthUser } from "@/lib/supabase/server";
import type { ExpenseWithSplits, Settlement } from "@/types";
import { NextResponse } from "next/server";

// GET /api/balances
// The current user's position in every group they belong to, computed in one
// request (instead of one /api/groups/[id]/balances call per group).
//
// - groups: per group, how much the user is owed / owes using the pairwise
//   ledger (what the dashboard and the groups list show).
// - debts: the simplified debts that involve the user, across all groups,
//   enriched with counterpart profiles (what the balances page shows).

type ExpenseRow = {
  id: string;
  group_id: string;
  paid_by: string | null;
  pending_paid_by: string | null;
  amount_toman: number;
  expense_splits:
    | {
        user_id: string | null;
        pending_member_id: string | null;
        amount_owed: number;
      }[]
    | null;
};

type SettlementRow = {
  group_id: string;
  from_user: string;
  to_user: string;
  amount_toman: number;
};

const PAGE = 1000; // PostgREST's default max rows per request

export async function GET() {
  try {
    const supabase = await createClient();
    const user = await getAuthUser(supabase);
    if (!user)
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: memberships, error: gmError } = await supabase
      .from("group_members")
      .select("group_id")
      .eq("user_id", user.id);
    if (gmError)
      return NextResponse.json({ error: gmError.message }, { status: 500 });

    const groupIds = (memberships ?? []).map((m) => m.group_id as string);
    if (groupIds.length === 0)
      return NextResponse.json({ groups: {}, debts: [] });

    const fetchAllExpenses = async (): Promise<ExpenseRow[]> => {
      const rows: ExpenseRow[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("expenses")
          .select(
            "id, group_id, paid_by, pending_paid_by, amount_toman, expense_splits (user_id, pending_member_id, amount_owed)",
          )
          .in("group_id", groupIds)
          .order("id")
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...((data ?? []) as ExpenseRow[]));
        if (!data || data.length < PAGE) return rows;
      }
    };

    const fetchAllSettlements = async (): Promise<SettlementRow[]> => {
      const rows: SettlementRow[] = [];
      for (let from = 0; ; from += PAGE) {
        const { data, error } = await supabase
          .from("settlements")
          .select("id, group_id, from_user, to_user, amount_toman")
          .in("group_id", groupIds)
          .order("id")
          .range(from, from + PAGE - 1);
        if (error) throw new Error(error.message);
        rows.push(...((data ?? []) as SettlementRow[]));
        if (!data || data.length < PAGE) return rows;
      }
    };

    const [expenseRows, settlementRows] = await Promise.all([
      fetchAllExpenses(),
      fetchAllSettlements(),
    ]);

    const expensesByGroup = new Map<string, ExpenseWithSplits[]>();
    for (const e of expenseRows) {
      const list = expensesByGroup.get(e.group_id) ?? [];
      list.push({
        id: e.id,
        paidBy: e.paid_by,
        pendingPaidBy: e.pending_paid_by,
        amountToman: e.amount_toman,
        splits: (e.expense_splits ?? []).map((s) => ({
          userId: s.user_id,
          pendingMemberId: s.pending_member_id,
          amountOwed: s.amount_owed,
        })),
      });
      expensesByGroup.set(e.group_id, list);
    }

    const settlementsByGroup = new Map<string, Settlement[]>();
    for (const s of settlementRows) {
      const list = settlementsByGroup.get(s.group_id) ?? [];
      list.push({
        fromUser: s.from_user,
        toUser: s.to_user,
        amountToman: s.amount_toman,
      });
      settlementsByGroup.set(s.group_id, list);
    }

    const groups: Record<string, { owed: number; owe: number }> = {};
    const myDebts: {
      groupId: string;
      fromMemberId: string;
      toMemberId: string;
      amountToman: number;
      hasHistory: boolean;
    }[] = [];

    for (const groupId of groupIds) {
      const expenses = expensesByGroup.get(groupId) ?? [];
      const settlements = settlementsByGroup.get(groupId) ?? [];

      let owed = 0;
      let owe = 0;
      for (const d of calculatePairwiseGroupDebts(expenses, settlements)) {
        if (d.toMemberId === user.id) owed += d.amountToman;
        if (d.fromMemberId === user.id) owe += d.amountToman;
      }
      groups[groupId] = { owed, owe };

      const settledWith = new Set<string>();
      for (const s of settlements) {
        if (s.fromUser === user.id) settledWith.add(s.toUser);
        if (s.toUser === user.id) settledWith.add(s.fromUser);
      }

      for (const d of calculateSimplifiedGroupDebts(expenses, settlements)) {
        if (d.fromMemberId !== user.id && d.toMemberId !== user.id) continue;
        const other = d.fromMemberId === user.id ? d.toMemberId : d.fromMemberId;
        myDebts.push({
          groupId,
          fromMemberId: d.fromMemberId,
          toMemberId: d.toMemberId,
          amountToman: d.amountToman,
          hasHistory: settledWith.has(other),
        });
      }
    }

    const memberIds = Array.from(
      new Set(myDebts.flatMap((d) => [d.fromMemberId, d.toMemberId])),
    );

    const [{ data: profiles }, { data: pendingMembers }] =
      memberIds.length > 0
        ? await Promise.all([
            supabase
              .from("profiles")
              .select("id, full_name, avatar_color")
              .in("id", memberIds),
            supabase
              .from("pending_members")
              .select("id, email")
              .in("id", memberIds),
          ])
        : [{ data: [] }, { data: [] }];

    const profileMap = new Map<
      string,
      { full_name: string; avatar_color: string | null }
    >();
    for (const p of profiles ?? []) {
      profileMap.set(p.id, {
        full_name: p.full_name,
        avatar_color: p.avatar_color,
      });
    }
    const pendingMap = new Map<string, string>();
    for (const p of pendingMembers ?? []) pendingMap.set(p.id, p.email);

    const debts = myDebts.map((d) => ({
      groupId: d.groupId,
      fromUser: d.fromMemberId,
      toUser: d.toMemberId,
      amountToman: d.amountToman,
      hasHistory: d.hasHistory,
      fromIsPending: pendingMap.has(d.fromMemberId),
      fromEmail: pendingMap.get(d.fromMemberId),
      toIsPending: pendingMap.has(d.toMemberId),
      toEmail: pendingMap.get(d.toMemberId),
      fromUserProfile: profileMap.get(d.fromMemberId) ?? null,
      toUserProfile: profileMap.get(d.toMemberId) ?? null,
    }));

    return NextResponse.json({ groups, debts });
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "Failed to calculate balances";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
