"use client";

import { useState } from "react";
import { Check, Clock, Copy, Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/components/ui/Toast";
import { hapticError, hapticSuccess } from "@/lib/haptics";
import { memberFromAddResponse, type AddMemberResponse } from "./members";
import type { Member } from "./types";

type PendingInviteResult = {
  email: string;
  inviteText: string;
};

type AddMemberDrawerProps = {
  open: boolean;
  onClose: () => void;
  groupId: string;
  onMemberAdded: (member: Member) => void;
};

/**
 * Add a member by email. A registered user is added straight away and the
 * drawer closes; an unknown email becomes a pending member and the drawer
 * shows their invite text to copy.
 */
export function AddMemberDrawer({
  open,
  onClose,
  groupId,
  onMemberAdded,
}: AddMemberDrawerProps) {
  const { toast } = useToast();
  const [emailInput, setEmailInput] = useState("");
  const [addingMember, setAddingMember] = useState(false);
  const [pendingInviteResult, setPendingInviteResult] =
    useState<PendingInviteResult | null>(null);
  const [copyDone, setCopyDone] = useState(false);

  const handleClose = () => {
    onClose();
    setEmailInput("");
    setPendingInviteResult(null);
    setCopyDone(false);
  };

  const handleAddMember = async () => {
    const email = emailInput.trim().toLowerCase();
    if (!email) return;
    setAddingMember(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data: AddMemberResponse & { error?: string } = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add member");
        return;
      }
      const member = memberFromAddResponse(data);
      if (data.status === "added") {
        setEmailInput("");
        setPendingInviteResult(null);
        onClose();
        hapticSuccess();
        toast.success("Member added successfully");
      } else if (data.status === "pending") {
        setPendingInviteResult({
          email: data.pendingMember.email,
          inviteText: data.inviteText,
        });
        setEmailInput("");
        hapticSuccess();
      }
      if (member) onMemberAdded(member);
    } catch {
      hapticError();
      toast.error("Failed to add member");
    } finally {
      setAddingMember(false);
    }
  };

  const handleCopyInvite = async () => {
    if (!pendingInviteResult) return;
    try {
      await navigator.clipboard.writeText(pendingInviteResult.inviteText);
      setCopyDone(true);
      setTimeout(() => setCopyDone(false), 2000);
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  return (
    <Drawer open={open} onClose={handleClose} title="Add Member">
      <div className="flex flex-col gap-4">
        {!pendingInviteResult && (
          <Input
            label="Email address"
            type="email"
            placeholder="friend@example.com"
            value={emailInput}
            onChange={(e) => {
              setEmailInput(e.target.value);
              setPendingInviteResult(null);
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !addingMember && emailInput.trim()) {
                handleAddMember();
              }
            }}
          />
        )}

        {/* Pending invite result card */}
        {pendingInviteResult && (
          <div className="rounded-lg border-2 border-ink bg-surface-alt shadow-[4px_4px_0px_#0D0D0D] p-4 flex flex-col gap-3">
            <div className="flex items-start gap-2 text-sm">
              <Clock size={16} className="text-ink-muted mt-0.5 shrink-0" />
              <span className="text-ink-muted leading-snug">
                <span className="font-semibold text-ink">
                  {pendingInviteResult.email}
                </span>{" "}
                hasn&apos;t signed up yet — added as pending
              </span>
            </div>
            <div className="flex gap-2">
              <Button
                variant="secondary"
                onClick={handleCopyInvite}
                className="flex items-center gap-1.5"
              >
                {copyDone ? (
                  <>
                    <Check size={14} />
                    Copied!
                  </>
                ) : (
                  <>
                    <Copy size={14} />
                    Copy invite
                  </>
                )}
              </Button>
              <Button
                variant="ghost"
                onClick={() => {
                  setPendingInviteResult(null);
                  setEmailInput("");
                  setCopyDone(false);
                }}
              >
                Dismiss
              </Button>
            </div>
          </div>
        )}

        {!pendingInviteResult && (
          <Button
            variant="primary"
            fullWidth
            onClick={handleAddMember}
            disabled={addingMember || !emailInput.trim()}
            className="flex items-center justify-center gap-2"
          >
            {addingMember ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Adding...
              </>
            ) : (
              "Add Member"
            )}
          </Button>
        )}
      </div>
    </Drawer>
  );
}
