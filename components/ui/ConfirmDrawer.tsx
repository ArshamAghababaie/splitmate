"use client";

import { type ReactNode } from "react";
import { Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";

type ConfirmDrawerProps = {
  open: boolean;
  onClose: () => void;
  title: string;
  /** Explanation shown above the buttons. */
  children: ReactNode;
  confirmLabel: string;
  /** Label next to the spinner while `busy`, e.g. "Deleting...". */
  busyLabel: string;
  busy: boolean;
  onConfirm: () => void;
};

/** Bottom-sheet confirmation for a destructive action: danger + Cancel. */
export function ConfirmDrawer({
  open,
  onClose,
  title,
  children,
  confirmLabel,
  busyLabel,
  busy,
  onConfirm,
}: ConfirmDrawerProps) {
  return (
    <Drawer open={open} onClose={onClose} title={title}>
      <div className="flex flex-col gap-4">
        {children}
        <Button
          variant="danger"
          fullWidth
          onClick={onConfirm}
          disabled={busy}
          className="flex items-center justify-center gap-2"
        >
          {busy ? (
            <>
              <Loader2 size={16} className="animate-spin" />
              {busyLabel}
            </>
          ) : (
            confirmLabel
          )}
        </Button>
        <Button variant="secondary" fullWidth onClick={onClose}>
          Cancel
        </Button>
      </div>
    </Drawer>
  );
}
