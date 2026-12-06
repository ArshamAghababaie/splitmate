"use client";

import { useState } from "react";
import {
  Link2,
  Loader2,
  MoreVertical,
  UserPlus,
  UserX,
  Users,
} from "lucide-react";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { Button } from "@/components/ui/Button";
import { Drawer } from "@/components/ui/Drawer";
import { ConfirmDrawer } from "@/components/ui/ConfirmDrawer";
import { useToast } from "@/components/ui/Toast";
import { hapticError, hapticSuccess } from "@/lib/haptics";
import { formatAmount } from "@/lib/format";
import { fetchJSON } from "@/lib/api";
import { copyTextAsync } from "@/lib/clipboard";
import type { FriendProfile } from "@/types";
import { AddMemberDrawer } from "./AddMemberDrawer";
import { AddFriendsDrawer } from "./AddFriendsDrawer";
import { memberFromAddResponse, type AddMemberResponse } from "./members";
import type { GroupView, Member, SetGroup } from "./types";

type MembersTabProps = {
  groupId: string;
  group: GroupView | null;
  userId: string;
  isCreator: boolean;
  /** Optimistic edit of the cached group. */
  setGroup: SetGroup;
};

export function MembersTab({
  groupId,
  group,
  userId,
  isCreator,
  setGroup,
}: MembersTabProps) {
  const { toast } = useToast();
  const [addMemberOpen, setAddMemberOpen] = useState(false);

  // Add from friends state
  const [friendsSheetOpen, setFriendsSheetOpen] = useState(false);
  const [friendsToAdd, setFriendsToAdd] = useState<FriendProfile[]>([]);
  const [friendsLoading, setFriendsLoading] = useState(false);
  const [addingFriendId, setAddingFriendId] = useState<string | null>(null);

  // Remove member state
  const [copyingInviteId, setCopyingInviteId] = useState<string | null>(null);
  const [memberActionTarget, setMemberActionTarget] = useState<Member | null>(
    null,
  );
  const [memberBalanceLoading, setMemberBalanceLoading] = useState(false);
  const [removeMemberTarget, setRemoveMemberTarget] = useState<{
    member: Member;
    balance: number;
  } | null>(null);
  const [removingMember, setRemovingMember] = useState(false);
  const [removePendingTarget, setRemovePendingTarget] = useState<Member | null>(
    null,
  );
  const [removingPendingMember, setRemovingPendingMember] = useState(false);

  const addMemberLocally = (member: Member) =>
    setGroup((prev) =>
      prev ? { ...prev, members: [...prev.members, member] } : prev,
    );

  const removeMemberLocally = (memberId: string) =>
    setGroup((prev) =>
      prev
        ? { ...prev, members: prev.members.filter((m) => m.id !== memberId) }
        : prev,
    );

  // Add from friends
  const openFriendsSheet = async () => {
    setFriendsSheetOpen(true);
    setFriendsLoading(true);
    try {
      const data = await fetchJSON<{ friends: FriendProfile[] }>(
        `/api/groups/${groupId}/friends-to-add`,
      );
      setFriendsToAdd(data.friends ?? []);
    } catch {
      toast.error("Failed to load friends");
    } finally {
      setFriendsLoading(false);
    }
  };

  const handleAddFriendToGroup = async (friend: FriendProfile) => {
    setAddingFriendId(friend.id);
    try {
      const res = await fetch(`/api/groups/${groupId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: friend.email }),
      });
      const data: AddMemberResponse & { error?: string } = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to add member");
        return;
      }
      setFriendsToAdd((prev) => prev.filter((f) => f.id !== friend.id));
      hapticSuccess();
      toast.success(`${friend.full_name} added`);
      const member = memberFromAddResponse(data);
      if (member) addMemberLocally(member);
    } catch {
      hapticError();
      toast.error("Failed to add member");
    } finally {
      setAddingFriendId(null);
    }
  };

  // Called straight from the click so iOS keeps the user gesture.
  const handleCopyPendingInvite = (member: Member) => {
    setCopyingInviteId(member.id);
    copyTextAsync(async () => {
      const res = await fetch(
        `/api/groups/${groupId}/pending-members/${member.id}/invite`,
        { method: "POST" },
      );
      const data = await res.json();
      if (!res.ok || !data.inviteText) {
        throw new Error(data.error || "Failed to get invite");
      }
      return data.inviteText as string;
    })
      .then(() => {
        hapticSuccess();
        toast.success("Invite copied");
      })
      .catch(() => {
        hapticError();
        toast.error("Could not copy invite");
      })
      .finally(() => setCopyingInviteId(null));
  };

  // Remove member — routes to the balance-check flow for active members,
  // or straight to a simple confirmation for pending (no expenses) members
  const handleRemoveMemberAction = (member: Member) => {
    if (member.isPending) {
      setMemberActionTarget(null);
      setRemovePendingTarget(member);
    } else {
      handleRemoveMemberClick(member);
    }
  };

  const handleConfirmRemovePending = async () => {
    if (!removePendingTarget) return;
    const member = removePendingTarget;
    setRemovingPendingMember(true);
    try {
      const res = await fetch(
        `/api/groups/${groupId}/pending-members/${member.id}`,
        { method: "DELETE" },
      );
      if (res.ok) {
        hapticSuccess();
        toast.success(`${member.email} removed from group`);
        removeMemberLocally(member.id);
        setRemovePendingTarget(null);
      } else {
        const data = await res.json();
        hapticError();
        toast.error(data.error || "Failed to remove member");
      }
    } catch {
      hapticError();
      toast.error("Failed to remove member");
    } finally {
      setRemovingPendingMember(false);
    }
  };

  const handleRemoveMemberClick = async (member: Member) => {
    setMemberBalanceLoading(true);
    try {
      const res = await fetch(
        `/api/groups/${groupId}/members/${member.id}/balance`,
      );
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Failed to fetch balance");
        return;
      }
      setMemberActionTarget(null);
      setRemoveMemberTarget({ member, balance: data.balance });
    } catch {
      toast.error("Failed to fetch balance");
    } finally {
      setMemberBalanceLoading(false);
    }
  };

  const handleConfirmRemoveMember = async () => {
    if (!removeMemberTarget) return;
    const { member } = removeMemberTarget;
    setRemovingMember(true);
    try {
      const res = await fetch(`/api/groups/${groupId}/members/${member.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        hapticSuccess();
        toast.success(`${member.fullName} removed from group`);
        removeMemberLocally(member.id);
        setRemoveMemberTarget(null);
      } else {
        const data = await res.json();
        hapticError();
        toast.error(data.error || "Failed to remove member");
      }
    } catch {
      hapticError();
      toast.error("Failed to remove member");
    } finally {
      setRemovingMember(false);
    }
  };

  const memberMenuButton = (m: Member) => (
    <button
      onClick={() => setMemberActionTarget(m)}
      className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-ink hover:bg-surface-alt transition-colors duration-150"
    >
      <MoreVertical size={14} />
    </button>
  );

  return (
    <>
      {isCreator && (
        <div className="flex flex-wrap gap-4.5 sm:gap-2">
          <Button
            variant="secondary"
            onClick={() => setAddMemberOpen(true)}
            className="flex items-center justify-center gap-2"
          >
            <UserPlus size={16} />
            New Member
          </Button>
          <Button
            variant="secondary"
            onClick={openFriendsSheet}
            className="flex items-center justify-center gap-2"
          >
            <Users size={16} />
            From Friends
          </Button>
        </div>
      )}
      <div className="space-y-2">
        {(group?.members ?? []).map((m) => (
          <Card key={m.id} className="flex items-center gap-3">
            {m.isPending ? (
              <GhostAvatar />
            ) : (
              <Avatar
                userId={m.id}
                name={m.fullName ?? m.email}
                color={m.avatarColor}
              />
            )}
            <div className="flex-1 min-w-0">
              {m.isPending ? (
                <p className="text-sm font-semibold truncate text-ink-muted">
                  {m.email}
                </p>
              ) : (
                <p className="text-sm font-semibold truncate">
                  {m.fullName}
                  {m.id === userId && (
                    <span className="text-ink-muted font-normal"> (you)</span>
                  )}
                </p>
              )}
              {!m.isPending && (
                <p className="text-xs text-ink-muted truncate">{m.email}</p>
              )}
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {m.isPending ? (
                <>
                  <span className="text-xs font-semibold text-ink/50 bg-ink/8 px-2 py-0.5 rounded border border-ink/20">
                    Pending
                  </span>
                  <button
                    onClick={() => handleCopyPendingInvite(m)}
                    disabled={copyingInviteId === m.id}
                    aria-label="Copy invite link"
                    className="flex h-7 w-7 items-center justify-center rounded-lg border-2 border-ink hover:bg-surface-alt transition-colors duration-150 disabled:opacity-50"
                  >
                    {copyingInviteId === m.id ? (
                      <Loader2 size={14} className="animate-spin" />
                    ) : (
                      <Link2 size={14} />
                    )}
                  </button>
                  {isCreator && memberMenuButton(m)}
                </>
              ) : (
                <>
                  {m.id === group?.createdBy && (
                    <span className="text-xs font-semibold text-primary-hover bg-primary/20 px-2 py-0.5 rounded border border-ink/20">
                      Creator
                    </span>
                  )}
                  {isCreator && m.id !== group?.createdBy && memberMenuButton(m)}
                </>
              )}
            </div>
          </Card>
        ))}
      </div>

      {/* Member action menu */}
      <Drawer
        open={!!memberActionTarget}
        onClose={() => setMemberActionTarget(null)}
        title="Member Actions"
      >
        <div className="flex flex-col gap-2">
          <button
            onClick={() =>
              memberActionTarget && handleRemoveMemberAction(memberActionTarget)
            }
            disabled={memberBalanceLoading}
            className="flex items-center gap-3 w-full rounded-lg border-2 border-ink bg-negative/10 px-4 py-3 text-left text-sm font-semibold text-negative hover:bg-negative/20 transition-colors duration-150 disabled:opacity-50"
          >
            {memberBalanceLoading ? (
              <Loader2 size={18} className="animate-spin" />
            ) : (
              <UserX size={18} />
            )}
            Remove from group
          </button>
        </div>
      </Drawer>

      {/* Remove member confirmation */}
      <ConfirmDrawer
        open={!!removeMemberTarget}
        onClose={() => setRemoveMemberTarget(null)}
        title="Remove Member"
        confirmLabel={
          removeMemberTarget?.balance === 0 ? "Remove" : "Remove Anyway"
        }
        busyLabel="Removing..."
        busy={removingMember}
        onConfirm={handleConfirmRemoveMember}
      >
        {removeMemberTarget &&
          (removeMemberTarget.balance === 0 ? (
            <p className="text-sm text-ink-muted">
              Remove{" "}
              <span className="font-semibold text-ink">
                {removeMemberTarget.member.fullName}
              </span>{" "}
              from the group? Their past expenses won&apos;t be affected.
            </p>
          ) : (
            <>
              <p className="text-sm text-ink-muted">
                <span className="font-semibold text-ink">
                  {removeMemberTarget.member.fullName}
                </span>{" "}
                {removeMemberTarget.balance > 0 ? (
                  <>
                    is still owed{" "}
                    <span className="font-semibold text-ink">
                      {formatAmount(removeMemberTarget.balance)} Toman
                    </span>{" "}
                    by the group.
                  </>
                ) : (
                  <>
                    still owes the group{" "}
                    <span className="font-semibold text-ink">
                      {formatAmount(removeMemberTarget.balance)} Toman
                    </span>
                    .
                  </>
                )}
              </p>
              <p className="text-sm text-ink-muted">
                Removing them will revoke their access, but all past expenses
                and balances will remain in the group history.
              </p>
            </>
          ))}
      </ConfirmDrawer>

      {/* Remove pending member confirmation */}
      <ConfirmDrawer
        open={!!removePendingTarget}
        onClose={() => setRemovePendingTarget(null)}
        title="Remove Pending Member"
        confirmLabel="Remove"
        busyLabel="Removing..."
        busy={removingPendingMember}
        onConfirm={handleConfirmRemovePending}
      >
        {removePendingTarget && (
          <p className="text-sm text-ink-muted">
            Remove{" "}
            <span className="font-semibold text-ink">
              {removePendingTarget.email}
            </span>{" "}
            from the group? They haven&apos;t joined yet, so no expenses will
            be affected.
          </p>
        )}
      </ConfirmDrawer>

      <AddMemberDrawer
        open={addMemberOpen}
        onClose={() => setAddMemberOpen(false)}
        groupId={groupId}
        onMemberAdded={addMemberLocally}
      />

      <AddFriendsDrawer
        open={friendsSheetOpen}
        onClose={() => setFriendsSheetOpen(false)}
        loading={friendsLoading}
        friends={friendsToAdd}
        addingFriendId={addingFriendId}
        onAdd={handleAddFriendToGroup}
      />
    </>
  );
}
