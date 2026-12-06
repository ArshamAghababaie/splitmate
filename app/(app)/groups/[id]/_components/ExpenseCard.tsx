"use client";

import { ChevronDown, ChevronUp, Pencil, Trash2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { CategoryIcon } from "@/components/ui/CategoryIcon";
import { formatAmount, formatDate, relativeDate } from "@/lib/format";
import type { Expense, Member } from "./types";

type ExpenseCardProps = {
  expense: Expense;
  memberMap: Map<string, Member>;
  isExpanded: boolean;
  isSwiped: boolean;
  isFading: boolean;
  canModify: boolean;
  /** Tap on the row: closes the swipe if open, otherwise expands/collapses. */
  onTap: () => void;
  onTouchStart: (e: React.TouchEvent) => void;
  onTouchEnd: (e: React.TouchEvent) => void;
  onEdit: () => void;
  onDelete: () => void;
};

/** One expense row: swipe left to delete, tap to show the split details. */
export function ExpenseCard({
  expense: exp,
  memberMap,
  isExpanded,
  isSwiped,
  isFading,
  canModify,
  onTap,
  onTouchStart,
  onTouchEnd,
  onEdit,
  onDelete,
}: ExpenseCardProps) {
  return (
    <div
      className={`relative overflow-hidden rounded-lg transition-all duration-400 ${
        isFading ? "opacity-0 scale-95 max-h-0" : "max-h-125"
      }`}
    >
      {/* Swipe-to-delete background */}
      {canModify && (
        <div className="absolute inset-y-0 right-0 flex items-center bg-negative rounded-r-lg">
          <button
            onClick={onDelete}
            className="flex items-center gap-1 px-4 h-full text-white text-xs font-semibold"
          >
            <Trash2 size={14} />
            Delete
          </button>
        </div>
      )}

      <Card
        className={`relative overflow-hidden transition-transform duration-200 ${
          isSwiped && canModify ? "-translate-x-24" : "translate-x-0"
        }`}
        onTouchStart={onTouchStart}
        onTouchEnd={onTouchEnd}
      >
        <button
          className="flex w-full items-center gap-3 text-left"
          onClick={onTap}
        >
          <div className="flex h-10 w-10 items-center justify-center rounded-lg border-2 border-ink bg-primary p-1.5 shrink-0">
            <CategoryIcon
              icon={exp.categories?.icon ?? ""}
              size={18}
              className="text-ink"
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold truncate">
              {exp.description || exp.categories?.name || "Expense"}
            </p>
            <div className="flex items-center gap-1.5 text-xs text-ink-muted">
              {exp.payer &&
                (exp.payer.isPending ? (
                  <GhostAvatar size="sm" />
                ) : (
                  <Avatar
                    userId={exp.payer.id}
                    name={exp.payer.fullName ?? "?"}
                    size="sm"
                    color={exp.payer.avatarColor}
                  />
                ))}
              <span className="truncate max-w-[120px]">
                {exp.payer?.isPending
                  ? exp.payer.email
                  : (exp.payer?.fullName ?? "?")}
              </span>
              {exp.payer?.isPending && (
                <span className="text-ink-muted">(pending)</span>
              )}
              <span>&middot;</span>
              <span>{relativeDate(exp.expense_date)}</span>
            </div>
          </div>
          <div className="flex items-center gap-1 shrink-0">
            <span className="font-display font-bold text-sm text-ink">
              {formatAmount(exp.amount_toman)}
            </span>
            {isExpanded ? (
              <ChevronUp size={14} className="text-ink-muted" />
            ) : (
              <ChevronDown size={14} className="text-ink-muted" />
            )}
          </div>
        </button>

        {/* Expanded detail view */}
        <div
          className={`grid transition-[grid-template-rows] duration-300 ease-in-out ${
            isExpanded ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            <div className="mt-3 border-t border-ink/10 pt-3 space-y-3">
              {/* Payer + Category + Date */}
              <div className="flex items-center gap-3 text-xs">
                {exp.payer && (
                  <div className="flex items-center gap-1.5">
                    {exp.payer.isPending ? (
                      <GhostAvatar size="sm" />
                    ) : (
                      <Avatar
                        userId={exp.payer.id}
                        name={exp.payer.fullName ?? "?"}
                        size="sm"
                        color={exp.payer.avatarColor}
                      />
                    )}
                    <span className="font-semibold truncate max-w-[160px]">
                      {exp.payer.isPending
                        ? exp.payer.email
                        : exp.payer.fullName}
                    </span>
                    {exp.payer.isPending && (
                      <span className="text-ink-muted">(pending)</span>
                    )}
                    <span className="text-ink-muted">paid</span>
                  </div>
                )}
                <span className="text-ink-muted">&middot;</span>
                <span className="text-ink-muted">{exp.categories?.name}</span>
                <span className="text-ink-muted">&middot;</span>
                <span className="text-ink-muted">
                  {formatDate(exp.expense_date)}
                </span>
              </div>

              {/* Split breakdown */}
              {exp.expense_splits.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-ink-muted">
                    Split details
                  </p>
                  {exp.expense_splits.map((split, idx) => {
                    if (split.isPending) {
                      return (
                        <div
                          key={split.pendingMemberId ?? `pending-${idx}`}
                          className="flex items-center justify-between text-xs"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <GhostAvatar size="sm" />
                            <span className="text-ink-muted truncate max-w-[140px]">
                              {split.email ?? "Pending member"}
                            </span>
                          </div>
                          <span className="font-display font-semibold">
                            {formatAmount(split.amountOwed)} Toman
                          </span>
                        </div>
                      );
                    }
                    const member = memberMap.get(split.userId!);
                    return (
                      <div
                        key={split.userId}
                        className="flex items-center justify-between text-xs"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <Avatar
                            userId={split.userId!}
                            name={member?.fullName ?? "?"}
                            size="sm"
                            color={member?.avatarColor}
                          />
                          <span className="truncate max-w-[140px]">
                            {member?.fullName ?? "Unknown"}
                          </span>
                        </div>
                        <span className="font-display font-semibold">
                          {formatAmount(split.amountOwed)} Toman
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Creator actions */}
              {canModify && (
                <div className="flex items-center gap-2 pt-1">
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onEdit();
                    }}
                    className="flex items-center gap-1 rounded-lg border-2 border-ink bg-surface-alt px-3 py-1.5 text-xs font-semibold hover:bg-primary/20 transition-colors duration-150"
                  >
                    <Pencil size={12} />
                    Edit
                  </button>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete();
                    }}
                    className="flex items-center gap-1 rounded-lg border-2 border-ink bg-negative/10 px-3 py-1.5 text-xs font-semibold text-negative hover:bg-negative/20 transition-colors duration-150"
                  >
                    <Trash2 size={12} />
                    Delete
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </Card>
    </div>
  );
}
