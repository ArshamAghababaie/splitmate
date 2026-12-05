"use client";

import { useEffect, useState, useCallback } from "react";
import { CheckCircle, Check, Wallet } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { AmountDisplay } from "@/components/ui/AmountDisplay";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { PullToRefresh } from "@/components/ui/PullToRefresh";
import { SettleDrawer, type SettleDrawerDebt } from "@/components/shared/SettleDrawer";
import { DebtHistoryClock } from "@/components/shared/DebtHistory";
import {
  SettlementFilterPills,
  type SettlementFilter,
} from "@/components/shared/SettlementFilterPills";
import { createClient } from "@/lib/supabase/client";
import { fetchJSON } from "@/lib/api";

type DebtItem = {
  groupId: string;
  fromUser: string;
  toUser: string;
  fromIsPending: boolean;
  fromEmail?: string;
  toIsPending: boolean;
  toEmail?: string;
  amountToman: number;
  hasHistory?: boolean;
  fromUserProfile: { full_name: string; avatar_color: string | null } | null;
  toUserProfile: { full_name: string; avatar_color: string | null } | null;
};

type PersonBalance = {
  userId: string;
  name: string;
  avatarColor: string | null;
  isPending: boolean;
  email?: string;
  net: number;
  hasHistory: boolean;
  debts: DebtItem[];
};

export default function BalancesPage() {
  const [personBalances, setPersonBalances] = useState<PersonBalance[]>([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState("");
  const [netBalance, setNetBalance] = useState(0);
  const [totalOwed, setTotalOwed] = useState(0);
  const [totalOwe, setTotalOwe] = useState(0);
  const [settleDebt, setSettleDebt] = useState<DebtItem | null>(null);
  const [settledIds, setSettledIds] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState<SettlementFilter>("all");

  const loadData = useCallback(async () => {
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      setUserId(user.id);

      const groupsData = await fetchJSON<{ id: string }[]>("/api/groups");
      if (!Array.isArray(groupsData)) return;

      const allDebts: DebtItem[] = [];
      await Promise.all(
        groupsData.map(async (g: { id: string }) => {
          const balData = await fetchJSON<{ debts: DebtItem[] }>(
            `/api/groups/${g.id}/balances?mode=simplified`,
          );
          if (!balData?.debts) return;
          for (const d of balData.debts) {
            if (d.fromUser === user.id || d.toUser === user.id) {
              allDebts.push({ ...d, groupId: g.id });
            }
          }
        }),
      );

      let owed = 0;
      let owe = 0;
      const personMap = new Map<string, PersonBalance>();

      for (const d of allDebts) {
        const youOwe = d.fromUser === user.id;
        const otherId = youOwe ? d.toUser : d.fromUser;
        const otherProfile = youOwe ? d.toUserProfile : d.fromUserProfile;
        const otherIsPending = youOwe ? d.toIsPending : d.fromIsPending;
        const otherEmail = youOwe ? d.toEmail : d.fromEmail;
        const amount = youOwe ? -d.amountToman : d.amountToman;

        if (youOwe) owe += d.amountToman;
        else owed += d.amountToman;

        const existing = personMap.get(otherId);
        if (existing) {
          existing.net += amount;
          existing.debts.push(d);
          if (d.hasHistory) existing.hasHistory = true;
        } else {
          personMap.set(otherId, {
            userId: otherId,
            name: otherIsPending
              ? (otherEmail ?? "Pending")
              : (otherProfile?.full_name ?? "Unknown"),
            avatarColor: otherProfile?.avatar_color ?? null,
            isPending: otherIsPending,
            email: otherEmail,
            net: amount,
            hasHistory: !!d.hasHistory,
            debts: [d],
          });
        }
      }

      setTotalOwed(owed);
      setTotalOwe(owe);
      setNetBalance(owed - owe);
      setPersonBalances(
        Array.from(personMap.values()).sort(
          (a, b) => Math.abs(b.net) - Math.abs(a.net),
        ),
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const handleDebtSettled = (amountToman: number) => {
    if (!settleDebt) return;
    if (amountToman >= settleDebt.amountToman) {
      const key = `${settleDebt.fromUser}-${settleDebt.toUser}-${settleDebt.groupId}`;
      setSettledIds((prev) => new Set(prev).add(key));
    }
    loadData();
  };

  const debtToSettleDrawerDebt = (d: DebtItem): SettleDrawerDebt => ({
    fromUser: d.fromUser,
    toUser: d.toUser,
    fromName: d.fromIsPending
      ? (d.fromEmail ?? "?")
      : (d.fromUserProfile?.full_name ?? "?"),
    toName: d.toIsPending
      ? (d.toEmail ?? "?")
      : (d.toUserProfile?.full_name ?? "?"),
    amountToman: d.amountToman,
  });

  const handleRefresh = useCallback(async () => {
    await loadData();
  }, [loadData]);

  const balanceLabel =
    netBalance > 0
      ? "You are owed"
      : netBalance < 0
        ? "You owe"
        : "All settled up";

  const filteredPersonBalances = personBalances.filter((p) => {
    if (filter === "you-owe") return p.net < 0;
    if (filter === "owed-to-you") return p.net > 0;
    return true;
  });

  return (
    <PullToRefresh onRefresh={handleRefresh}>
      <PageHeader icon={<Wallet size={18} />} title="Balances" />

      <div className="flex flex-col gap-4 p-4">
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : (
          <>
            <Card className="text-center">
              <p className="text-xs text-ink-muted mb-1">{balanceLabel}</p>
              {netBalance !== 0 ? (
                <AmountDisplay
                  amount={netBalance}
                  showSign
                  className="text-2xl"
                />
              ) : (
                <p className="font-display text-2xl font-bold text-neutral">
                  0
                </p>
              )}
              <div className="mt-3 flex justify-center gap-6 text-xs">
                <div>
                  <span className="text-ink-muted">Owed to you: </span>
                  <span className="font-display font-bold text-positive">
                    {totalOwed.toLocaleString("en-US")}
                  </span>
                </div>
                <div>
                  <span className="text-ink-muted">You owe: </span>
                  <span className="font-display font-bold text-negative">
                    {totalOwe.toLocaleString("en-US")}
                  </span>
                </div>
              </div>
            </Card>

            <SettlementFilterPills value={filter} onChange={setFilter} />

            {personBalances.length === 0 ? (
              <EmptyState
                icon={CheckCircle}
                message="All settled up!"
                subtext="No outstanding balances"
                iconClassName="bg-positive/20"
              />
            ) : filteredPersonBalances.length === 0 ? (
              <EmptyState
                icon={CheckCircle}
                message="Nothing here"
                subtext="No balances match this filter"
                iconClassName="bg-positive/20"
              />
            ) : (
              <div className="space-y-2">
                {filteredPersonBalances.map((person) => {
                  const isSettled = person.debts.every((d) =>
                    settledIds.has(`${d.fromUser}-${d.toUser}-${d.groupId}`),
                  );
                  const canSettle = !isSettled && !person.isPending;
                  return (
                    <div key={person.userId} className="flex flex-col gap-1">
                      <Card
                        className={`transition-all duration-500 ${
                          isSettled ? "opacity-40" : ""
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          {person.isPending ? (
                            <GhostAvatar />
                          ) : (
                            <Avatar
                              userId={person.userId}
                              name={person.name}
                              color={person.avatarColor}
                            />
                          )}
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              <p
                                className={`text-sm font-semibold truncate ${person.isPending ? "text-ink-muted" : ""}`}
                              >
                                {person.name}
                              </p>
                              {person.isPending && (
                                <span className="text-xs font-semibold text-ink/50 bg-ink/5 px-1.5 py-0.5 rounded border border-ink/20 shrink-0">
                                  Pending
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-ink-muted">
                              {person.net > 0 ? "Owes you" : "You owe"}
                            </p>
                          </div>
                          {isSettled ? (
                            <div className="flex items-center gap-1 text-positive text-sm font-semibold">
                              <Check size={16} />
                              Settled!
                            </div>
                          ) : (
                            <>
                              <AmountDisplay
                                amount={person.net}
                                className="text-sm transition-colors duration-700"
                              />
                              {canSettle && (
                                <button
                                  onClick={() => setSettleDebt(person.debts[0])}
                                  className="flex items-center gap-1 rounded-lg border-2 border-ink bg-positive/10 px-2 py-1 text-xs font-semibold text-positive hover:bg-positive/20 active:translate-x-1 active:translate-y-1 active:shadow-none transition-all duration-150"
                                >
                                  <CheckCircle size={14} />
                                  Settle
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        {person.hasHistory && (
                          <DebtHistoryClock
                            currentUserId={userId}
                            otherUserId={person.userId}
                            otherName={person.name}
                          />
                        )}
                      </Card>
                      {person.isPending && (
                        <p className="text-xs text-ink-muted px-1 pt-1">
                          {person.email ?? person.name} &nbsp;hasn&apos;t signed
                          up yet. Their balance will update when they join.
                        </p>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </>
        )}
      </div>

      <SettleDrawer
        open={!!settleDebt}
        onClose={() => setSettleDebt(null)}
        debt={settleDebt ? debtToSettleDrawerDebt(settleDebt) : null}
        currentUserId={userId}
        groupId={settleDebt?.groupId ?? null}
        onSettled={handleDebtSettled}
      />
    </PullToRefresh>
  );
}
