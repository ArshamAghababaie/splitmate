"use client";

import { useState, useCallback, useMemo } from "react";
import { useParams } from "next/navigation";
import { Users, MoreHorizontal } from "lucide-react";
import useSWR from "swr";
import { PageHeader } from "@/components/layout/PageHeader";
import { FAB } from "@/components/layout/FAB";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { useToast } from "@/components/ui/Toast";
import { useCurrentUser } from "@/components/providers/AppProviders";
import type { SettlementFilter } from "@/components/shared/SettlementFilterPills";
import { getAvatarColor } from "@/lib/avatar-colors";
import { revalidateAll } from "@/lib/swr";
import { AddExpenseDrawer } from "../../dashboard/add-expense-drawer";
import { ExpensesTab } from "./_components/ExpensesTab";
import { BalancesTab } from "./_components/BalancesTab";
import { MembersTab } from "./_components/MembersTab";
import { GroupActionsDrawer } from "./_components/GroupActionsDrawer";
import type {
  BalanceMode,
  DebtItem,
  Expense,
  GroupResponse,
  SetGroup,
} from "./_components/types";

const EMPTY_EXPENSES: Expense[] = [];
const EMPTY_DEBTS: DebtItem[] = [];

const TABS = [
  { key: "expenses" as const, label: "Expenses" },
  { key: "balances" as const, label: "Balances" },
  { key: "members" as const, label: "Members" },
];

type Tab = (typeof TABS)[number]["key"];

export default function GroupDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { toast } = useToast();
  const { id: userId } = useCurrentUser();
  const [tab, setTab] = useState<Tab>("expenses");
  const [actionMenuOpen, setActionMenuOpen] = useState(false);

  // Add / edit expense drawer
  const [expenseOpen, setExpenseOpen] = useState(false);
  const [editExpense, setEditExpense] = useState<Expense | null>(null);

  // Per-tab view state kept here so it survives switching tabs.
  const [expandedExpense, setExpandedExpense] = useState<string | null>(null);
  const [balanceMode, setBalanceMode] = useState<BalanceMode>("detailed");
  // The filter belongs to one group: navigating to another group resets it.
  const [filterState, setFilterState] = useState<{
    groupId: string;
    filter: SettlementFilter;
  }>({ groupId: id, filter: "all" });
  const settlementFilter: SettlementFilter =
    filterState.groupId === id ? filterState.filter : "all";
  const setSettlementFilter = (filter: SettlementFilter) =>
    setFilterState({ groupId: id, filter });

  // Data comes from the shared SWR cache: revisiting a group renders the
  // cached copy immediately while a background request refreshes it. All
  // three load up front so every tab opens with its data ready.
  const groupQuery = useSWR<GroupResponse>(`/api/groups/${id}`);
  const expensesQuery = useSWR<Expense[]>(`/api/groups/${id}/expenses`);
  const debtsQuery = useSWR<{ debts: DebtItem[] }>(
    `/api/groups/${id}/balances?mode=${balanceMode}`,
    { keepPreviousData: true },
  );

  const loading = groupQuery.isLoading || expensesQuery.isLoading;
  const expenses = expensesQuery.data ?? EMPTY_EXPENSES;
  const debts = debtsQuery.data?.debts ?? EMPTY_DEBTS;
  const groupData = groupQuery.data;
  const group = useMemo(
    () =>
      groupData?.group
        ? {
            name: groupData.group.name,
            createdBy: groupData.group.createdBy,
            members: groupData.members ?? [],
          }
        : null,
    [groupData],
  );

  const { mutate: mutateGroup } = groupQuery;
  const { mutate: mutateExpenses } = expensesQuery;

  // Optimistic local edits to the cached group (member added/removed, rename).
  const setGroup = useCallback<SetGroup>(
    (update) => {
      mutateGroup(
        (prev) => {
          if (!prev?.group) return prev;
          const next = update({
            name: prev.group.name,
            createdBy: prev.group.createdBy,
            members: prev.members ?? [],
          });
          if (!next) return prev;
          return {
            group: { ...prev.group, name: next.name, createdBy: next.createdBy },
            members: next.members,
          };
        },
        { revalidate: false },
      );
    },
    [mutateGroup],
  );

  const setExpenses = useCallback(
    (update: (prev: Expense[]) => Expense[]) => {
      mutateExpenses((prev) => update(prev ?? []), { revalidate: false });
    },
    [mutateExpenses],
  );

  const isCreator = group?.createdBy === userId;

  const loadData = useCallback(async () => {
    await revalidateAll();
  }, []);

  const editDataMemo = useMemo(
    () =>
      editExpense
        ? {
            id: editExpense.id,
            description: editExpense.description,
            amountToman: editExpense.amount_toman,
            categoryId: editExpense.category_id ?? "",
            paidBy:
              editExpense.paid_by ??
              (editExpense.pending_paid_by ? null : userId),
            pendingPaidBy: editExpense.pending_paid_by ?? null,
            groupId: editExpense.group_id ?? id,
            expenseDate: editExpense.expense_date,
            splits: editExpense.expense_splits.map((s) => ({
              userId: s.userId,
              pendingMemberId: s.pendingMemberId,
              amountOwed: s.amountOwed,
            })),
          }
        : undefined,
    [editExpense, userId, id],
  );

  return (
    <PullToRefresh onRefresh={loadData}>
      <PageHeader
        icon={<Users size={18} />}
        title={group?.name ?? "..."}
        showBack
        accentColor={getAvatarColor(id)}
        action={
          <button
            onClick={() => setActionMenuOpen(true)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-ink bg-surface hover:bg-surface-alt transition-colors duration-150"
          >
            <MoreHorizontal size={16} />
          </button>
        }
      />

      <div className="flex border-b-2 border-ink bg-surface">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`flex-1 py-2.5 text-xs font-semibold transition-colors duration-150 ${
              tab === t.key
                ? "border-b-2 border-primary text-ink bg-primary/20"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-3 p-4">
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : tab === "expenses" ? (
          <ExpensesTab
            expenses={expenses}
            members={group?.members ?? []}
            userId={userId}
            expandedExpense={expandedExpense}
            onExpandedChange={setExpandedExpense}
            onAddExpense={() => setExpenseOpen(true)}
            onEditExpense={setEditExpense}
            setExpenses={setExpenses}
          />
        ) : tab === "balances" ? (
          <BalancesTab
            groupId={id}
            userId={userId}
            debts={debts}
            balancesLoading={debtsQuery.isLoading}
            balanceMode={balanceMode}
            onBalanceModeChange={setBalanceMode}
            settlementFilter={settlementFilter}
            onSettlementFilterChange={setSettlementFilter}
            onSettled={loadData}
          />
        ) : (
          <MembersTab
            groupId={id}
            group={group}
            userId={userId}
            isCreator={isCreator}
            setGroup={setGroup}
          />
        )}
      </div>

      <FAB onClick={() => setExpenseOpen(true)} />

      <GroupActionsDrawer
        open={actionMenuOpen}
        onClose={() => setActionMenuOpen(false)}
        groupId={id}
        isCreator={isCreator}
      />

      {/* Add / Edit expense drawer */}
      <AddExpenseDrawer
        open={expenseOpen || !!editExpense}
        onClose={() => {
          setExpenseOpen(false);
          setEditExpense(null);
        }}
        groups={group ? [{ id, name: group.name }] : []}
        userId={userId}
        prefilledGroupId={id}
        onSuccess={() => {
          loadData();
          if (editExpense) toast.success("Expense updated");
          else toast.success("Expense added");
        }}
        editData={editDataMemo}
      />
    </PullToRefresh>
  );
}
