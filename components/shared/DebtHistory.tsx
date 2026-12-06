"use client";

import { useState } from "react";
import { Clock, ChevronDown, Loader2 } from "lucide-react";
import { formatAmountWithCurrency } from "@/lib/format";
import { fetchJSON } from "@/lib/api";

type SettlementRow = {
  id: string;
  amount_toman: number;
  settled_at: string;
  from_user: string;
  to_user: string;
};

function formatHistoryDate(dateStr: string): string {
  const date = new Date(dateStr);
  const day = String(date.getDate()).padStart(2, "0");
  const month = date.toLocaleDateString("en-US", { month: "short" });
  return `${day} ${month} ${date.getFullYear()}`;
}

type DebtHistoryProps = {
  currentUserId: string;
  otherUserId: string;
  otherName: string;
};

export function DebtHistoryClock({
  currentUserId,
  otherUserId,
  otherName,
}: DebtHistoryProps) {
  const [expanded, setExpanded] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  const [rows, setRows] = useState<SettlementRow[] | null>(null);

  const handleToggle = async () => {
    const next = !expanded;
    setExpanded(next);
    if (next && rows === null && !loading) {
      setLoading(true);
      setError(false);
      try {
        const data = await fetchJSON<{ settlements: SettlementRow[] }>(
          `/api/settlements/between/${otherUserId}`,
        );
        setRows(data.settlements ?? []);
      } catch {
        setError(true);
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="mt-3 -mx-4 -mb-4 overflow-hidden rounded-b-lg border-t border-[#0D0D0D1A]">
      <button
        onClick={handleToggle}
        aria-expanded={expanded}
        className="flex w-full items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-ink-muted hover:text-ink hover:bg-surface-alt transition-colors duration-150"
      >
        <Clock size={14} />
        History
        <ChevronDown
          size={14}
          className={`transition-transform duration-200 ${expanded ? "rotate-180" : ""}`}
        />
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ease-out ${
          expanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-[#0D0D0D1A] px-4 pt-3 pb-1 flex flex-col">
            {loading ? (
              <div className="flex justify-center py-2">
                <Loader2 size={14} className="animate-spin text-ink-muted" />
              </div>
            ) : error ? (
              <p className="text-xs text-ink-muted text-center py-1">
                Could not load history
              </p>
            ) : rows && rows.length > 0 ? (
              rows.map((r, i) => (
                <div
                  key={r.id}
                  className={`flex items-center justify-between py-1.5 text-xs gap-2 ${
                    i > 0 ? "border-t border-[#0D0D0D0F]" : ""
                  }`}
                >
                  <span className="text-ink-muted shrink-0">
                    {formatHistoryDate(r.settled_at)}
                  </span>
                  <span
                    className="min-w-0 flex-1 truncate text-center font-semibold"
                    title={r.from_user === currentUserId ? undefined : otherName}
                  >
                    {r.from_user === currentUserId ? "You paid" : otherName}
                  </span>
                  <span className="font-display font-bold shrink-0">
                    {formatAmountWithCurrency(r.amount_toman)}
                  </span>
                </div>
              ))
            ) : (
              <p className="text-xs text-ink-muted text-center py-1">
                No history yet
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
