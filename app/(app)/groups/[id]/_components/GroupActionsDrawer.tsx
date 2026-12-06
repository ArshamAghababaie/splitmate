"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { LogOut, Trash2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { useToast } from "@/components/ui/Toast";

type GroupActionsDrawerProps = {
  open: boolean;
  onClose: () => void;
  groupId: string;
  isCreator: boolean;
};

/** The "..." menu: delete the group (creator) or leave it (everyone else). */
export function GroupActionsDrawer({
  open,
  onClose,
  groupId,
  isCreator,
}: GroupActionsDrawerProps) {
  const router = useRouter();
  const { toast } = useToast();
  const [deleteGroupOpen, setDeleteGroupOpen] = useState(false);
  const [leaveGroupOpen, setLeaveGroupOpen] = useState(false);
  const [deletingGroup, setDeletingGroup] = useState(false);
  const [leavingGroup, setLeavingGroup] = useState(false);

  const handleDeleteGroup = async () => {
    setDeletingGroup(true);
    try {
      const res = await fetch(`/api/groups/${groupId}`, { method: "DELETE" });
      if (res.ok) {
        toast.success("Group deleted");
        router.push("/groups");
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to delete group");
      }
    } catch {
      toast.error("Failed to delete group");
    } finally {
      setDeletingGroup(false);
      setDeleteGroupOpen(false);
    }
  };

  const handleLeaveGroup = async () => {
    setLeavingGroup(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/members/me`, {
        method: "DELETE",
      });
      if (res.ok) {
        toast.success("Left group");
        router.push("/groups");
      } else {
        const data = await res.json();
        toast.error(data.error || "Failed to leave group");
      }
    } catch {
      toast.error("Failed to leave group");
    } finally {
      setLeavingGroup(false);
      setLeaveGroupOpen(false);
    }
  };

  return (
    <>
      <Drawer open={open} onClose={onClose} title="Group Actions">
        <div className="flex flex-col gap-2">
          {isCreator ? (
            <button
              onClick={() => {
                onClose();
                setDeleteGroupOpen(true);
              }}
              className="flex items-center gap-3 w-full rounded-lg border-2 border-ink bg-negative/10 px-4 py-3 text-left text-sm font-semibold text-negative hover:bg-negative/20 transition-colors duration-150"
            >
              <Trash2 size={18} />
              Delete Group
            </button>
          ) : (
            <button
              onClick={() => {
                onClose();
                setLeaveGroupOpen(true);
              }}
              className="flex items-center gap-3 w-full rounded-lg border-2 border-ink bg-surface-alt px-4 py-3 text-left text-sm font-semibold text-ink hover:bg-ink/5 transition-colors duration-150"
            >
              <LogOut size={18} />
              Leave Group
            </button>
          )}
        </div>
      </Drawer>

      <ConfirmDrawer
        open={deleteGroupOpen}
        onClose={() => setDeleteGroupOpen(false)}
        title="Delete Group"
        confirmLabel="Delete Group"
        busyLabel="Deleting..."
        busy={deletingGroup}
        onConfirm={handleDeleteGroup}
      >
        <p className="text-sm text-ink-muted">
          Delete this group? All expenses, splits, and settlements will be
          permanently removed. This cannot be undone.
        </p>
      </ConfirmDrawer>

      <ConfirmDrawer
        open={leaveGroupOpen}
        onClose={() => setLeaveGroupOpen(false)}
        title="Leave Group"
        confirmLabel="Leave Group"
        busyLabel="Leaving..."
        busy={leavingGroup}
        onConfirm={handleLeaveGroup}
      >
        <p className="text-sm text-ink-muted">
          Leave this group? You will no longer see its expenses or balances.
        </p>
      </ConfirmDrawer>
    </>
  );
}
