"use client";

import { useState } from "react";
import { CheckCircle } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { AmountDisplay } from "@/components/ui/AmountDisplay";
import { EmptyState } from "@/components/ui/EmptyState";
import {
  SettleDrawer,
  type SettleDrawerDebt,
} from "@/components/shared/SettleDrawer";
import { DebtHistoryClock } from "@/components/shared/DebtHistory";
import {
  SettlementFilterPills,
  type SettlementFilter,
} from "@/components/shared/SettlementFilterPills";
import type { BalanceMode, DebtItem } from "./types";

const BALANCE_MODE_OPTIONS: { value: BalanceMode; label: string }[] = [
  { value: "detailed", label: "Detailed" },
  { value: "simplified", label: "Simplified" },
];

const debtToSettleDrawerDebt = (d: DebtItem): SettleDrawerDebt => ({
  fromUser: d.fromUser,
  toUser: d.toUser,
  fromName: d.fromIsPending
    ? (d.fromEmail ?? "?")
    : (d.fromUserProfile?.full_name ?? "?"),
  toName: d.toIsPending ? (d.toEmail ?? "?") : (d.toUserProfile?.full_name ?? "?"),
  amountToman: d.amountToman,
});

type BalancesTabProps = {
  groupId: string;
  userId: string;
  debts: DebtItem[];
  balancesLoading: boolean;
  // Mode and filter live in the page so they survive switching tabs, and
  // the debts query runs there so the tab opens with data already loaded.
  balanceMode: BalanceMode;
  onBalanceModeChange: (mode: BalanceMode) => void;
  settlementFilter: SettlementFilter;
  onSettlementFilterChange: (filter: SettlementFilter) => void;
  /** Called after a settlement is recorded, to refresh the data. */
  onSettled: () => void;
};

export function BalancesTab({
  groupId,
  userId,
  debts,
  balancesLoading,
  balanceMode,
  onBalanceModeChange,
  settlementFilter,
  onSettlementFilterChange,
  onSettled,
}: BalancesTabProps) {
  const [settleDebt, setSettleDebt] = useState<DebtItem | null>(null);
  const [settledKeys, setSettledKeys] = useState<Set<string>>(new Set());

  const handleDebtSettled = (amountToman: number) => {
    if (!settleDebt) return;
    if (amountToman >= settleDebt.amountToman) {
      const key = `${settleDebt.fromUser}-${settleDebt.toUser}`;
      setSettledKeys((prev) => new Set(prev).add(key));
    }
    onSettled();
  };

  const filteredDebts = debts.filter((d) => {
    if (settlementFilter === "you-owe") return d.fromUser === userId;
    if (settlementFilter === "owed-to-you") return d.toUser === userId;
    return true;
  });

  return (
    <>
      <SettlementFilterPills
        value={settlementFilter}
        onChange={onSettlementFilterChange}
      />
      <div className="flex gap-1 rounded-lg border-2 border-ink bg-surface-alt p-1">
        {BALANCE_MODE_OPTIONS.map((opt) => (
          <button
            key={opt.value}
            onClick={() => onBalanceModeChange(opt.value)}
            disabled={balancesLoading}
            className={`flex-1 rounded-md px-2 py-1.5 text-xs font-semibold transition-all duration-150 ${
              balanceMode === opt.value
                ? "bg-primary text-ink border-2 border-ink shadow-[2px_2px_0px_#0D0D0D]"
                : "text-ink-muted hover:text-ink"
            }`}
          >
            {opt.label}
          </button>
        ))}
      </div>
      {balanceMode === "simplified" && (
        <p className="text-xs text-ink-muted px-1">
          Shows the fewest transactions needed to settle up — a debt here may
          combine balances with other members.
        </p>
      )}
      {debts.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          message="All settled up!"
          subtext="No outstanding balances"
          iconClassName="bg-positive/20"
        />
      ) : filteredDebts.length === 0 ? (
        <EmptyState
          icon={CheckCircle}
          message="Nothing here"
          subtext="No balances match this filter"
          iconClassName="bg-positive/20"
        />
      ) : (
        filteredDebts.map((d, i) => {
          const key = `${d.fromUser}-${d.toUser}`;
          const isSettled = settledKeys.has(key);
          const hasPending = d.fromIsPending || d.toIsPending;
          const canSettle =
            !isSettled &&
            !hasPending &&
            (d.fromUser === userId || d.toUser === userId);

          const fromName = d.fromIsPending
            ? (d.fromEmail ?? "Pending")
            : (d.fromUserProfile?.full_name ?? "?");
          const toName = d.toIsPending
            ? (d.toEmail ?? "Pending")
            : (d.toUserProfile?.full_name ?? "?");

          const otherUserId = d.fromUser === userId ? d.toUser : d.fromUser;
          const otherName = d.fromUser === userId ? toName : fromName;

          return (
            <div key={i} className="flex flex-col gap-1">
              <Card
                className={`transition-all duration-500 ${
                  isSettled ? "opacity-40" : ""
                }`}
              >
                <div className="flex items-center gap-3">
                  {d.fromIsPending ? (
                    <GhostAvatar size="sm" />
                  ) : (
                    <Avatar
                      userId={d.fromUser}
                      name={fromName}
                      size="sm"
                      color={d.fromUserProfile?.avatar_color}
                    />
                  )}
                  <div className="flex-1 min-w-0 text-sm">
                    <span className="font-semibold">
                      {d.fromUser === userId ? "You" : fromName}
                    </span>
                    <span className="text-ink-muted">
                      {d.fromUser === userId ? " owe " : " owes "}
                    </span>
                    <span className="font-semibold">
                      {d.toUser === userId ? "you" : toName}
                    </span>
                  </div>
                  {isSettled ? (
                    <div className="flex items-center gap-1 text-positive text-sm font-semibold">
                      <CheckCircle size={16} />
                      Settled!
                    </div>
                  ) : (
                    <>
                      <AmountDisplay
                        amount={d.amountToman}
                        showCurrency={false}
                        className="text-sm transition-colors duration-700"
                      />
                      {canSettle && (
                        <button
                          onClick={() => setSettleDebt(d)}
                          className="flex items-center gap-1 rounded-lg border-2 border-ink bg-positive/10 px-2 py-1 text-xs font-semibold text-positive hover:bg-positive/20 active:translate-x-1 active:translate-y-1 active:shadow-none transition-all duration-150"
                        >
                          <CheckCircle size={14} />
                          Settle
                        </button>
                      )}
                    </>
                  )}
                </div>
                {d.hasHistory && !hasPending && (
                  <DebtHistoryClock
                    currentUserId={userId}
                    otherUserId={otherUserId}
                    otherName={otherName}
                  />
                )}
              </Card>
              {hasPending && (
                <p className="text-xs text-ink-muted px-1 pt-1">
                  {d.fromIsPending ? d.fromEmail : d.toEmail}{" "}
                  &nbsp;hasn&apos;t signed up yet. Their balance will update
                  when they join.
                </p>
              )}
            </div>
          );
        })
      )}

      <SettleDrawer
        open={!!settleDebt}
        onClose={() => setSettleDebt(null)}
        debt={settleDebt ? debtToSettleDrawerDebt(settleDebt) : null}
        currentUserId={userId}
        groupId={groupId}
        onSettled={handleDebtSettled}
      />
    </>
  );
}
