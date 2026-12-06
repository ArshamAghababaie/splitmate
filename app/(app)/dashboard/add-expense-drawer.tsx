"use client";

import { useState } from "react";
import useSWR from "swr";
import { Loader2, ChevronLeft, ChevronRight, Check } from "lucide-react";
import { hapticSuccess, hapticError, hapticLight } from "@/lib/haptics";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { Card } from "@/components/ui/Card";
import { AmountDisplay } from "@/components/ui/AmountDisplay";
import { CategorySelector } from "@/components/shared/CategorySelector";
import { SplitTypeSelector } from "@/components/shared/SplitTypeSelector";
import { getCategoryIcon } from "@/lib/category-icons";
import { formatAmount } from "@/lib/format";
import type { CategoryGroup } from "@/types";

type Group = { id: string; name: string };
type Member = {
  id: string;
  fullName: string | null;
  email: string;
  avatarColor?: string | null;
  isPending: boolean;
};

type SplitEntry = {
  userId: string | null;
  pendingMemberId: string | null;
  amountOwed: number;
};

type EditData = {
  id: string;
  description: string;
  amountToman: number;
  categoryId: string;
  paidBy: string | null;
  pendingPaidBy?: string | null;
  groupId: string;
  expenseDate: string;
  splits: {
    userId: string | null;
    pendingMemberId?: string | null;
    amountOwed: number;
  }[];
};

type AddExpenseDrawerProps = {
  open: boolean;
  onClose: () => void;
  groups: Group[];
  userId: string;
  prefilledGroupId?: string;
  onSuccess?: () => void;
  editData?: EditData;
};

/** Amount per id for an equal split; the remainder goes to the first ids. */
function equalShares(amount: number, ids: string[]): Map<string, number> {
  const shares = new Map<string, number>();
  if (ids.length === 0) return shares;
  const base = Math.floor(amount / ids.length);
  const remainder = amount % ids.length;
  ids.forEach((id, i) => shares.set(id, base + (i < remainder ? 1 : 0)));
  return shares;
}

const EMPTY_CATEGORIES: CategoryGroup[] = [];
const EMPTY_MEMBERS: Member[] = [];

export function AddExpenseDrawer({
  open,
  onClose,
  groups,
  userId,
  prefilledGroupId,
  onSuccess,
  editData,
}: AddExpenseDrawerProps) {
  const [step, setStep] = useState(1);
  const [categorySelectorOpen, setCategorySelectorOpen] = useState(false);
  const [groupId, setGroupId] = useState(prefilledGroupId ?? "");
  const [categoryId, setCategoryId] = useState("");
  const [amount, setAmount] = useState("");
  const [description, setDescription] = useState("");
  const [paidBy, setPaidBy] = useState(userId);
  const [pendingPaidBy, setPendingPaidBy] = useState("");
  const [splitType, setSplitType] = useState<"equal" | "custom" | "percentage">(
    "equal",
  );
  const [customSplits, setCustomSplits] = useState<Record<string, string>>({});
  const [percentageSplits, setPercentageSplits] = useState<
    Record<string, string>
  >({});
  // Equal split only: members left out of this expense (everyone is in by default).
  const [excludedIds, setExcludedIds] = useState<Set<string>>(() => new Set());
  // Edit mode: id of the expense whose split type has been worked out once
  // its group's members are loaded (Equal if the splits are an exact equal
  // split of some members, else Custom).
  const [splitModeFor, setSplitModeFor] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  // Follow a new prefilled group (state adjusted during render, not in an
  // effect).
  const [prevPrefilledGroupId, setPrevPrefilledGroupId] =
    useState(prefilledGroupId);
  if (prefilledGroupId !== prevPrefilledGroupId) {
    setPrevPrefilledGroupId(prefilledGroupId);
    if (prefilledGroupId) setGroupId(prefilledGroupId);
  }

  // Categories are reference data: load once, then reuse the cached copy.
  const { data: categoryData } = useSWR<CategoryGroup[]>(
    open ? "/api/categories" : null,
    { revalidateIfStale: false, revalidateOnFocus: false },
  );
  const categoryGroups = Array.isArray(categoryData)
    ? categoryData
    : EMPTY_CATEGORIES;

  // Same cache key as the group page, so members are usually already loaded.
  const { data: groupData } = useSWR<{ members?: Member[] }>(
    groupId ? `/api/groups/${groupId}` : null,
  );
  const members =
    groupId && Array.isArray(groupData?.members)
      ? groupData.members
      : EMPTY_MEMBERS;

  const resetForm = () => {
    setStep(1);
    setAmount("");
    setDescription("");
    setCategoryId("");
    setGroupId(prefilledGroupId ?? "");
    setPaidBy(userId);
    setPendingPaidBy("");
    setSplitType("equal");
    setCustomSplits({});
    setPercentageSplits({});
    setExcludedIds(new Set());
    setSplitModeFor(null);
    setError("");
    setSubmitting(false);
  };

  // Reset the form when the drawer closes and fill it from `editData` when it
  // opens for an edit. Runs during render when either input changes; the
  // initial "previous" values are closed/no-edit so a drawer that mounts
  // already open with editData still gets filled.
  const [prevOpen, setPrevOpen] = useState(false);
  const [prevEditData, setPrevEditData] = useState<EditData | undefined>();
  if (open !== prevOpen || editData !== prevEditData) {
    setPrevOpen(open);
    setPrevEditData(editData);
    if (!open) {
      resetForm();
    } else if (editData) {
      setAmount(String(editData.amountToman));
      setDescription(editData.description);
      setCategoryId(editData.categoryId);
      setPaidBy(editData.paidBy ?? "");
      setPendingPaidBy(editData.pendingPaidBy ?? "");
      setGroupId(editData.groupId);
      // Split type (Equal vs Custom) is chosen once members load — see below.
      const custom: Record<string, string> = {};
      for (const s of editData.splits) {
        const key = s.userId ?? s.pendingMemberId;
        if (key) custom[key] = String(s.amountOwed);
      }
      setCustomSplits(custom);
    }
  }

  if (
    open &&
    editData &&
    splitModeFor !== editData.id &&
    groupId === editData.groupId &&
    members.length > 0
  ) {
    setSplitModeFor(editData.id);
    const owed = new Map<string, number>();
    for (const s of editData.splits) {
      const key = s.userId ?? s.pendingMemberId;
      if (key && s.amountOwed > 0) owed.set(key, s.amountOwed);
    }
    const memberIds = new Set(members.map((m) => m.id));
    const allKnown = [...owed.keys()].every((id) => memberIds.has(id));
    // Same order the Equal tab uses, so saving unchanged moves nothing.
    const sharingIds = members.filter((m) => owed.has(m.id)).map((m) => m.id);
    const expected = equalShares(editData.amountToman, sharingIds);
    const isEqual =
      allKnown &&
      sharingIds.length > 0 &&
      sharingIds.every((id) => expected.get(id) === owed.get(id));
    if (isEqual) {
      setSplitType("equal");
      setExcludedIds(
        new Set(members.filter((m) => !owed.has(m.id)).map((m) => m.id)),
      );
    } else {
      setSplitType("custom");
    }
  }

  const amountNum = parseInt(amount, 10) || 0;

  // Members who can appear in splits (all, including pending)
  const splitMembers = groupId
    ? members
    : [
        {
          id: userId,
          fullName: "You",
          email: "",
          avatarColor: null,
          isPending: false,
        },
      ];

  // Members who can be payer (all members including pending)
  const payerMembers = groupId
    ? members
    : [
        {
          id: userId,
          fullName: "You",
          email: "",
          avatarColor: null,
          isPending: false,
        },
      ];

  const computedSplits = (): SplitEntry[] => {
    if (splitMembers.length === 0) return [];

    if (splitType === "equal") {
      // Only the people still ticked share the cost; the rest get no split.
      const sharing = splitMembers.filter((m) => !excludedIds.has(m.id));
      const shares = equalShares(amountNum, sharing.map((m) => m.id));
      return sharing.map((m) => ({
        userId: m.isPending ? null : m.id,
        pendingMemberId: m.isPending ? m.id : null,
        amountOwed: shares.get(m.id) ?? 0,
      }));
    }

    if (splitType === "custom") {
      return splitMembers.map((m) => ({
        userId: m.isPending ? null : m.id,
        pendingMemberId: m.isPending ? m.id : null,
        amountOwed: parseInt(customSplits[m.id] ?? "0", 10) || 0,
      }));
    }

    // percentage
    return splitMembers.map((m) => {
      const pct = parseFloat(percentageSplits[m.id] ?? "0") || 0;
      return {
        userId: m.isPending ? null : m.id,
        pendingMemberId: m.isPending ? m.id : null,
        amountOwed: Math.round((amountNum * pct) / 100),
      };
    });
  };

  const toggleExcluded = (id: string) => {
    hapticLight();
    setExcludedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };
  const sharingCount = splitMembers.filter((m) => !excludedIds.has(m.id)).length;
  const allIncluded = sharingCount === splitMembers.length;
  const toggleAll = () => {
    hapticLight();
    setExcludedIds(
      allIncluded ? new Set(splitMembers.map((m) => m.id)) : new Set(),
    );
  };
  const equalToggleable = splitType === "equal" && splitMembers.length > 1;

  const splitsTotal = computedSplits().reduce((s, x) => s + x.amountOwed, 0);
  const splitValid = splitsTotal === amountNum && amountNum > 0;

  const canProceedStep1 =
    amountNum > 0 && description.trim().length > 0 && categoryId;
  const canProceedStep2 = splitValid;

  const getMemberLabel = (id: string) => {
    const m = members.find((m) => m.id === id);
    if (!m) return "You";
    if (m.isPending) return m.email;
    return m.fullName ?? m.email;
  };

  const selectedGroup = categoryGroups.find((g) =>
    g.subcategories.some((c) => c.id === categoryId),
  );
  const selectedCategory = selectedGroup?.subcategories.find(
    (c) => c.id === categoryId,
  );

  const isEditing = !!editData;

  const handleSubmit = async () => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    try {
      const url = isEditing ? `/api/expenses/${editData.id}` : "/api/expenses";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId: groupId || null,
          paidBy: pendingPaidBy ? null : paidBy || null,
          pendingPaidBy: pendingPaidBy || null,
          categoryId,
          amountToman: amountNum,
          description: description.trim(),
          expenseDate: isEditing
            ? editData.expenseDate
            : new Date().toISOString().split("T")[0],
          splits: computedSplits(),
        }),
      });

      if (!res.ok) {
        const text = await res.text();
        let message = isEditing
          ? "Failed to update expense"
          : "Failed to create expense";
        try {
          const data = JSON.parse(text);
          message = data.error || message;
        } catch {
          console.error("Non-JSON error response:", text);
        }
        throw new Error(message);
      }

      hapticSuccess();
      onClose();
      if (onSuccess) onSuccess();
      else window.location.reload();
    } catch (e) {
      hapticError();
      setError(
        e instanceof Error
          ? e.message
          : isEditing
            ? "Failed to update expense"
            : "Failed to create expense",
      );
      setSubmitting(false);
    }
  };

  const stepTitle =
    step === 1
      ? isEditing
        ? "Edit Expense"
        : "Add Expense"
      : step === 2
        ? "Split"
        : "Confirm";

  return (
    <Drawer open={open} onClose={onClose} title={stepTitle}>
      <div className="flex flex-col gap-4">
        {/* Step indicators */}
        <div className="flex items-center justify-center gap-2">
          {[1, 2, 3].map((s) => (
            <div
              key={s}
              className={`h-2 rounded-full transition-all duration-300 ${
                s === step
                  ? "w-8 bg-primary"
                  : s < step
                    ? "w-2 bg-positive"
                    : "w-2 bg-surface-alt"
              } border border-ink/20`}
            />
          ))}
        </div>

        {/* STEP 1: Basic Info */}
        {step === 1 && (
          <>
            <div className="text-center">
              <input
                style={{ fontSize: 40 }}
                type="text"
                inputMode="numeric"
                placeholder="0"
                value={amount}
                onChange={(e) => {
                  const val = e.target.value.replace(/\D/g, "");
                  setAmount(val);
                }}
                className="w-full bg-transparent text-center font-display font-bold text-ink placeholder:text-ink-muted/30 focus:outline-none"
              />
              <p className="text-sm text-ink-muted mt-1">Toman</p>
            </div>

            <Input
              label="Description"
              placeholder="e.g. Pizza dinner"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
            />

            <div>
              <label className="text-sm font-medium text-ink mb-1.5 block">
                Category
              </label>
              <button
                type="button"
                onClick={() => setCategorySelectorOpen(true)}
                className="w-full flex items-center gap-3 rounded-lg border-2 border-ink bg-surface-alt px-3 py-2.5 text-left transition-all duration-150 hover:shadow-[2px_2px_0px_#0d0d0d]"
              >
                {selectedCategory ? (
                  <>
                    {(() => {
                      const Icon = getCategoryIcon(selectedCategory.icon);
                      return <Icon size={18} className="text-ink" />;
                    })()}
                    <span className="text-sm font-medium text-ink">
                      {selectedGroup?.name} › {selectedCategory.name}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-ink-muted">
                    Select category
                  </span>
                )}
              </button>
            </div>

            <CategorySelector
              open={categorySelectorOpen}
              onClose={() => setCategorySelectorOpen(false)}
              groups={categoryGroups}
              selectedId={categoryId}
              onSelect={(leaf) => {
                setCategoryId(leaf.id);
                setCategorySelectorOpen(false);
              }}
            />

            <div>
              <label className="text-sm font-medium text-ink mb-1.5 block">
                Who paid?
              </label>
              <div className="flex gap-2 overflow-x-auto pb-1">
                {(payerMembers.length > 0
                  ? payerMembers
                  : [
                      {
                        id: userId,
                        fullName: "You",
                        email: "",
                        avatarColor: null,
                        isPending: false,
                      },
                    ]
                ).map((m) => {
                  const isSelected = m.isPending
                    ? pendingPaidBy === m.id
                    : paidBy === m.id;
                  return (
                    <button
                      key={m.id}
                      onClick={() => {
                        if (m.isPending) {
                          setPendingPaidBy(m.id);
                          setPaidBy("");
                        } else {
                          setPaidBy(m.id);
                          setPendingPaidBy("");
                        }
                      }}
                      className={`flex flex-col items-center gap-1 rounded-lg p-2 min-w-15 transition-all duration-150 ${
                        isSelected
                          ? "border-2 border-ink bg-primary shadow-[2px_2px_0px_#0D0D0D]"
                          : "border-2 border-transparent hover:border-ink/30"
                      }`}
                    >
                      {m.isPending ? (
                        <GhostAvatar size="sm" />
                      ) : (
                        <Avatar
                          userId={m.id}
                          name={m.fullName ?? m.email}
                          size="sm"
                          color={m.avatarColor}
                        />
                      )}
                      <span className="text-[10px] font-medium text-ink truncate max-w-14">
                        {m.isPending
                          ? m.email.split("@")[0]
                          : m.id === userId
                            ? "You"
                            : (m.fullName ?? m.email).split(" ")[0]}
                      </span>
                      {m.isPending && (
                        <span className="text-[8px] text-ink-muted leading-none">
                          (pending)
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="text-sm font-medium text-ink mb-1.5 block">
                Group
              </label>
              <select
                value={groupId}
                onChange={(e) => setGroupId(e.target.value)}
                className="w-full rounded-lg border-2 border-ink bg-surface-alt px-3 py-2.5 text-sm text-ink focus:outline-none focus:border-ink focus:shadow-[2px_2px_0px_#0d0d0d] transition-all duration-150"
              >
                <option value="">No group (personal)</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </select>
            </div>

            <Button
              variant="primary"
              fullWidth
              disabled={!canProceedStep1}
              onClick={() => {
                setError("");
                setStep(2);
              }}
              className="flex items-center justify-center gap-2"
            >
              Next
              <ChevronRight size={16} />
            </Button>
          </>
        )}

        {/* STEP 2: Split */}
        {step === 2 && (
          <>
            <Card className="text-center py-2">
              <p className="text-xs text-ink-muted">Splitting</p>
              <p className="font-display text-xl font-bold">
                {formatAmount(amountNum)}{" "}
                <span className="text-sm font-normal text-ink-muted">
                  Toman
                </span>
              </p>
            </Card>

            {groupId && splitMembers.length > 1 && (
              <SplitTypeSelector
                value={splitType}
                onChange={(t) => {
                  setSplitType(t);
                  setCustomSplits({});
                  setPercentageSplits({});
                }}
              />
            )}

            {equalToggleable && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-ink-muted">
                  {sharingCount} of {splitMembers.length} sharing
                </span>
                <button
                  type="button"
                  onClick={toggleAll}
                  className="min-h-9 rounded-lg border-2 border-ink bg-surface px-3 py-1.5 text-xs font-semibold active:translate-x-[1px] active:translate-y-[1px]"
                >
                  {allIncluded ? "Deselect all" : "Select all"}
                </button>
              </div>
            )}

            <div className="space-y-2">
              {splitMembers.map((m) => {
                const splits = computedSplits();
                const mySplit = splits.find((s) =>
                  m.isPending ? s.pendingMemberId === m.id : s.userId === m.id,
                );
                const included = !excludedIds.has(m.id);
                return (
                  <div
                    key={m.id}
                    {...(equalToggleable && {
                      role: "checkbox",
                      "aria-checked": included,
                      tabIndex: 0,
                      onClick: () => toggleExcluded(m.id),
                      onKeyDown: (e: React.KeyboardEvent) => {
                        if (e.key === " " || e.key === "Enter") {
                          e.preventDefault();
                          toggleExcluded(m.id);
                        }
                      },
                    })}
                    className={`flex items-center gap-3 rounded-lg border-2 p-3 ${
                      equalToggleable
                        ? `cursor-pointer select-none transition-colors duration-150 ${
                            included
                              ? "border-ink bg-surface shadow-[2px_2px_0px_#0D0D0D]"
                              : "border-ink/20 bg-surface-alt text-ink-muted"
                          }`
                        : "border-ink/20 bg-surface"
                    }`}
                  >
                    {equalToggleable && (
                      <span
                        aria-hidden
                        className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border-2 border-ink transition-colors duration-150 ${
                          included ? "bg-primary" : "bg-surface"
                        }`}
                      >
                        {included && <Check size={14} strokeWidth={3} />}
                      </span>
                    )}
                    <span
                      className={`shrink-0 ${
                        equalToggleable && !included ? "opacity-40 grayscale" : ""
                      }`}
                    >
                      {m.isPending ? (
                        <GhostAvatar size="sm" />
                      ) : (
                        <Avatar
                          userId={m.id}
                          name={m.fullName ?? m.email}
                          size="sm"
                          color={m.avatarColor}
                        />
                      )}
                    </span>
                    <span
                      className={`flex-1 text-sm font-medium truncate ${
                        equalToggleable && !included ? "line-through" : ""
                      }`}
                    >
                      {m.isPending ? (
                        <>
                          <span className="truncate">{m.email}</span>
                          <span className="text-ink-muted"> (pending)</span>
                        </>
                      ) : m.id === userId ? (
                        "You"
                      ) : (
                        (m.fullName ?? m.email)
                      )}
                    </span>

                    {splitType === "equal" && (
                      <span
                        className={`font-display text-sm font-bold ${
                          included ? "" : "text-ink-muted"
                        }`}
                      >
                        {included ? formatAmount(mySplit?.amountOwed ?? 0) : "—"}
                      </span>
                    )}

                    {splitType === "custom" && (
                      <input
                        type="text"
                        inputMode="numeric"
                        placeholder="0"
                        value={customSplits[m.id] ?? ""}
                        onChange={(e) => {
                          const val = e.target.value.replace(/\D/g, "");
                          setCustomSplits((prev) => ({ ...prev, [m.id]: val }));
                        }}
                        className="w-24 rounded-lg border-2 border-ink bg-surface-alt px-2 py-1 text-right font-display text-sm font-bold focus:outline-none focus:shadow-[2px_2px_0px_#0d0d0d]"
                      />
                    )}

                    {splitType === "percentage" && (
                      <div className="flex items-center gap-1">
                        <input
                          type="text"
                          inputMode="decimal"
                          placeholder="0"
                          value={percentageSplits[m.id] ?? ""}
                          onChange={(e) => {
                            setPercentageSplits((prev) => ({
                              ...prev,
                              [m.id]: e.target.value,
                            }));
                          }}
                          className="w-16 rounded-lg border-2 border-ink bg-surface-alt px-2 py-1 text-right font-display text-sm font-bold focus:outline-none focus:shadow-[2px_2px_0px_#0d0d0d]"
                        />
                        <span className="text-xs text-ink-muted">%</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {equalToggleable && (
              <p
                className={`text-xs font-medium text-center ${
                  sharingCount > 0 ? "text-ink-muted" : "text-negative"
                }`}
              >
                {sharingCount > 0
                  ? "Tap a person to leave them out of this expense"
                  : "Select at least one person"}
              </p>
            )}

            {splitType !== "equal" && (
              <p
                className={`text-xs font-medium text-center ${
                  splitValid ? "text-positive" : "text-negative"
                }`}
              >
                Total: {formatAmount(splitsTotal)} / {formatAmount(amountNum)}{" "}
                Toman
                {splitValid ? " ✓" : " — must equal total"}
              </p>
            )}

            {error && (
              <p className="text-sm text-negative font-medium">{error}</p>
            )}

            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => setStep(1)}
                className="flex items-center gap-1"
              >
                <ChevronLeft size={16} />
                Back
              </Button>
              <Button
                variant="primary"
                fullWidth
                disabled={!canProceedStep2}
                onClick={() => {
                  setError("");
                  setStep(3);
                }}
                className="flex items-center justify-center gap-2"
              >
                Next
                <ChevronRight size={16} />
              </Button>
            </div>
          </>
        )}

        {/* STEP 3: Confirm */}
        {step === 3 && (
          <>
            <Card>
              <div className="space-y-3">
                <div className="flex justify-between text-sm">
                  <span className="text-ink-muted">Description</span>
                  <span className="font-medium">{description}</span>
                </div>
                <div className="border-t border-ink/10" />
                <div className="flex justify-between text-sm">
                  <span className="text-ink-muted">Amount</span>
                  <AmountDisplay amount={amountNum} className="text-sm" />
                </div>
                <div className="border-t border-ink/10" />
                <div className="flex justify-between text-sm">
                  <span className="text-ink-muted">Category</span>
                  <span className="font-medium">
                    {selectedGroup && selectedCategory
                      ? `${selectedGroup.name} › ${selectedCategory.name}`
                      : "—"}
                  </span>
                </div>
                <div className="border-t border-ink/10" />
                <div className="flex justify-between text-sm">
                  <span className="text-ink-muted">Paid by</span>
                  <span className="font-medium">
                    {pendingPaidBy
                      ? getMemberLabel(pendingPaidBy)
                      : paidBy === userId
                        ? "You"
                        : getMemberLabel(paidBy)}
                  </span>
                </div>
                {groupId && (
                  <>
                    <div className="border-t border-ink/10" />
                    <div className="flex justify-between text-sm">
                      <span className="text-ink-muted">Group</span>
                      <span className="font-medium">
                        {groups.find((g) => g.id === groupId)?.name ?? "—"}
                      </span>
                    </div>
                  </>
                )}
              </div>
            </Card>

            <div>
              <p className="text-xs font-semibold text-ink-muted mb-2">
                Split preview
              </p>
              <div className="space-y-1.5">
                {computedSplits().map((s) => {
                  const memberId = s.userId ?? s.pendingMemberId;
                  const m = members.find((m) => m.id === memberId);
                  const label = m?.isPending
                    ? m.email
                    : s.userId === userId
                      ? "You"
                      : getMemberLabel(s.userId ?? "");
                  return (
                    <div
                      key={memberId}
                      className="flex items-center justify-between text-sm"
                    >
                      <span className={m?.isPending ? "text-ink-muted" : ""}>
                        {label}
                      </span>
                      <span className="font-display font-bold">
                        {formatAmount(s.amountOwed)} Toman
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            {error && (
              <p className="text-sm text-negative font-medium">{error}</p>
            )}

            <div className="flex gap-3">
              <Button
                variant="secondary"
                onClick={() => setStep(2)}
                className="flex items-center gap-1"
              >
                <ChevronLeft size={16} />
                Back
              </Button>
              <Button
                variant="primary"
                fullWidth
                onClick={handleSubmit}
                disabled={submitting}
                className="flex items-center justify-center gap-2"
              >
                {submitting ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Saving...
                  </>
                ) : isEditing ? (
                  "Save Changes"
                ) : (
                  "Add Expense"
                )}
              </Button>
            </div>
          </>
        )}
      </div>
    </Drawer>
  );
}
