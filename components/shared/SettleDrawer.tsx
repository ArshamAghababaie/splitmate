"use client";

import { useState } from "react";
import { Loader2 } from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { AmountDisplay } from "@/components/ui/AmountDisplay";
import { useToast } from "@/components/ui/Toast";
import { hapticSuccess, hapticError } from "@/lib/haptics";
import { formatAmount } from "@/lib/format";

export type SettleDrawerDebt = {
  fromUser: string;
  toUser: string;
  fromName: string;
  toName: string;
  amountToman: number;
};

type SettleDrawerProps = {
  open: boolean;
  onClose: () => void;
  debt: SettleDrawerDebt | null;
  currentUserId: string;
  groupId: string | null;
  onSettled: (amountToman: number) => void;
};

export function SettleDrawer({
  open,
  onClose,
  debt,
  currentUserId,
  groupId,
  onSettled,
}: SettleDrawerProps) {
  const { toast } = useToast();
  const [mode, setMode] = useState<"full" | "partial">("full");
  const [partialInput, setPartialInput] = useState("");
  const [settling, setSettling] = useState(false);

  const handleClose = () => {
    setMode("full");
    setPartialInput("");
    onClose();
  };

  const max = debt?.amountToman ?? 0;
  const partialValue = parseInt(partialInput, 10);
  const isValidPartial =
    partialInput.trim() !== "" &&
    Number.isInteger(partialValue) &&
    partialValue >= 1 &&
    partialValue <= max;
  const amountToSettle = mode === "full" ? max : isValidPartial ? partialValue : 0;
  const canConfirm = !!debt && (mode === "full" || isValidPartial);
  const progressPct = max > 0 ? Math.min(100, Math.max(0, (amountToSettle / max) * 100)) : 0;

  const handleConfirm = async () => {
    if (!debt || !canConfirm) return;
    setSettling(true);
    try {
      const res = await fetch("/api/settlements", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupId,
          fromUser: debt.fromUser,
          toUser: debt.toUser,
          amountToman: amountToSettle,
        }),
      });
      if (res.ok) {
        hapticSuccess();
        toast.success(
          mode === "partial"
            ? `You settled ${formatAmount(amountToSettle)} Toman partially`
            : "Settlement recorded",
        );
        onSettled(amountToSettle);
        handleClose();
      } else {
        hapticError();
        toast.error("Failed to record settlement");
      }
    } catch {
      hapticError();
      toast.error("Failed to record settlement");
    } finally {
      setSettling(false);
    }
  };

  const fromLabel = debt && debt.fromUser === currentUserId ? "You" : debt?.fromName;
  const toLabel = debt && debt.toUser === currentUserId ? "you" : debt?.toName;

  return (
    <Drawer open={open} onClose={handleClose} title="Confirm Settlement">
      {debt && (
        <div className="flex flex-col gap-4">
          <Card className="text-center">
            <p className="text-sm text-ink-muted">
              {fromLabel} {debt.fromUser === currentUserId ? "pay" : "pays"}{" "}
              {toLabel}
            </p>
            <AmountDisplay amount={amountToSettle} className="text-2xl mt-1" />
          </Card>

          <div className="flex gap-1 rounded-lg border-2 border-ink p-1">
            {(
              [
                { value: "full" as const, label: "Fully Settle" },
                { value: "partial" as const, label: "Partial" },
              ]
            ).map((opt) => (
              <button
                key={opt.value}
                onClick={() => setMode(opt.value)}
                className={`flex-1 rounded-md px-3 py-2 text-xs font-semibold transition-all duration-150 ${
                  mode === opt.value
                    ? "bg-primary text-ink border-2 border-ink shadow-[4px_4px_0px_#0D0D0D]"
                    : "text-ink-muted border-2 border-transparent"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div
            className={`grid transition-[grid-template-rows] duration-150 ease-out ${
              mode === "partial" ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
            }`}
          >
            <div className="overflow-hidden">
              <div className="flex flex-col gap-2 pt-1">
                <input
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={max}
                  step={1}
                  placeholder="Enter amount"
                  value={partialInput}
                  onChange={(e) =>
                    setPartialInput(e.target.value.replace(/[^0-9]/g, ""))
                  }
                  className="w-full rounded-lg border-2 border-ink bg-surface-alt px-3 py-2.5 text-left text-sm font-display font-bold text-ink placeholder:font-normal placeholder:text-ink-muted focus:outline-none focus:shadow-[2px_2px_0px_#0D0D0D] transition-all duration-150 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                />
                <div className="flex flex-col gap-1">
                  <div className="h-1.5 w-full rounded-full bg-[#0D0D0D1A] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-primary transition-all duration-150"
                      style={{ width: `${progressPct}%` }}
                    />
                  </div>
                  <p className="text-xs font-semibold text-ink-muted">
                    {Math.round(progressPct)}% settlement
                  </p>
                </div>
              </div>
            </div>
          </div>

          <Button
            variant="primary"
            fullWidth
            onClick={handleConfirm}
            disabled={settling || !canConfirm}
            className="flex items-center justify-center gap-2"
          >
            {settling ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Settling...
              </>
            ) : (
              "Confirm Settlement"
            )}
          </Button>
          <Button variant="secondary" fullWidth onClick={handleClose}>
            Cancel
          </Button>
        </div>
      )}
    </Drawer>
  );
}
