"use client";

import { useRef, useState } from "react";
import { Clock } from "lucide-react";
import { EmptyState } from "@/components/ui/EmptyState";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { useToast } from "@/components/ui/Toast";
import { revalidateAll } from "@/lib/swr";
import { ExpenseCard } from "./ExpenseCard";
import type { Expense, Member } from "./types";

type ExpensesTabProps = {
  expenses: Expense[];
  members: Member[];
  userId: string;
  /** Lives in the page so the open row survives switching tabs. */
  expandedExpense: string | null;
  onExpandedChange: (expenseId: string | null) => void;
  onAddExpense: () => void;
  onEditExpense: (expense: Expense) => void;
  /** Optimistic edit of the cached expense list. */
  setExpenses: (update: (prev: Expense[]) => Expense[]) => void;
};

export function ExpensesTab({
  expenses,
  members,
  userId,
  expandedExpense,
  onExpandedChange,
  onAddExpense,
  onEditExpense,
  setExpenses,
}: ExpensesTabProps) {
  const { toast } = useToast();

  // Delete expense state
  const [deleteExpenseTarget, setDeleteExpenseTarget] = useState<string | null>(
    null,
  );
  const [deletingExpense, setDeletingExpense] = useState(false);
  const [fadingExpense, setFadingExpense] = useState<string | null>(null);

  // Swipe state
  const [swipedExpense, setSwipedExpense] = useState<string | null>(null);
  const touchStartX = useRef(0);
  const touchStartY = useRef(0);

  const memberMap = new Map<string, Member>();
  for (const m of members) {
    memberMap.set(m.id, m);
  }

  const handleDeleteExpense = async () => {
    if (!deleteExpenseTarget) return;
    setDeletingExpense(true);
    try {
      const res = await fetch(`/api/expenses/${deleteExpenseTarget}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setDeleteExpenseTarget(null);
        setFadingExpense(deleteExpenseTarget);
        setTimeout(() => {
          setExpenses((prev) =>
            prev.filter((e) => e.id !== deleteExpenseTarget),
          );
          setFadingExpense(null);
          revalidateAll();
        }, 400);
        toast.success("Expense deleted");
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete expense");
      }
    } catch {
      toast.error("Failed to delete expense");
    } finally {
      setDeletingExpense(false);
    }
  };

  // Swipe handlers for expense rows
  const handleTouchStart = (e: React.TouchEvent, expId: string) => {
    touchStartX.current = e.touches[0].clientX;
    touchStartY.current = e.touches[0].clientY;
    if (swipedExpense && swipedExpense !== expId) {
      setSwipedExpense(null);
    }
  };

  const handleTouchEnd = (e: React.TouchEvent, expId: string) => {
    const dx = e.changedTouches[0].clientX - touchStartX.current;
    const dy = Math.abs(e.changedTouches[0].clientY - touchStartY.current);
    if (dx < -60 && dy < 30) {
      setSwipedExpense(expId);
    } else if (dx > 30) {
      setSwipedExpense(null);
    }
  };

  return (
    <>
      {expenses.length === 0 ? (
        <EmptyState
          icon={Clock}
          message="No expenses yet"
          subtext="Add the first expense to get started"
          actionLabel="Add Expense"
          onAction={onAddExpense}
        />
      ) : (
        expenses.map((exp) => {
          const isExpanded = expandedExpense === exp.id;
          const isSwiped = swipedExpense === exp.id;
          return (
            <ExpenseCard
              key={exp.id}
              expense={exp}
              memberMap={memberMap}
              isExpanded={isExpanded}
              isSwiped={isSwiped}
              isFading={fadingExpense === exp.id}
              canModify={exp.created_by === userId}
              onTap={() => {
                if (isSwiped) {
                  setSwipedExpense(null);
                  return;
                }
                onExpandedChange(isExpanded ? null : exp.id);
              }}
              onTouchStart={(e) => handleTouchStart(e, exp.id)}
              onTouchEnd={(e) => handleTouchEnd(e, exp.id)}
              onEdit={() => onEditExpense(exp)}
              onDelete={() => setDeleteExpenseTarget(exp.id)}
            />
          );
        })
      )}

      <ConfirmDrawer
        open={!!deleteExpenseTarget}
        onClose={() => setDeleteExpenseTarget(null)}
        title="Delete Expense"
        confirmLabel="Delete"
        busyLabel="Deleting..."
        busy={deletingExpense}
        onConfirm={handleDeleteExpense}
      >
        <p className="text-sm text-ink-muted">
          Delete this expense? This cannot be undone.
        </p>
      </ConfirmDrawer>
    </>
  );
}
