"use client";

import { useEffect, useRef, useState } from "react";
import useSWR from "swr";
import {
  Users,
  UserPlus,
  Trash2,
  Loader2,
  Clock,
  Copy,
  Check,
  Link2,
} from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { copyTextAsync } from "@/lib/clipboard";
import { useToast } from "@/components/ui/Toast";
import { hapticSuccess, hapticError } from "@/lib/haptics";
import type { FriendProfile } from "@/types";

type InviteResult = { email: string; inviteText: string };

/** Registered friends by name, then pending ones by email (matches the API). */
function sortFriends(list: FriendProfile[]) {
  return [...list].sort((a, b) => {
    if (!!a.is_pending !== !!b.is_pending) return a.is_pending ? 1 : -1;
    return a.full_name.localeCompare(b.full_name);
  });
}

const EMPTY_FRIENDS: FriendProfile[] = [];

export default function FriendsPage() {
  const { toast } = useToast();
  const { data, isLoading: loading, mutate } = useSWR<{
    friends: FriendProfile[];
  }>("/api/friends");
  const friends = data?.friends ?? EMPTY_FRIENDS;
  // Optimistic edits to the cached list; no refetch needed.
  const setFriends = (
    update: FriendProfile[] | ((cur: FriendProfile[]) => FriendProfile[]),
  ) =>
    mutate(
      (cur) => ({
        friends:
          typeof update === "function" ? update(cur?.friends ?? []) : update,
      }),
      { revalidate: false },
    );
  const [addOpen, setAddOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [inviteResult, setInviteResult] = useState<InviteResult | null>(null);
  const [copyDone, setCopyDone] = useState(false);
  const [copyingId, setCopyingId] = useState<string | null>(null);
  const [friendToDelete, setFriendToDelete] = useState<FriendProfile | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (addOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [addOpen]);

  const closeAddDrawer = () => {
    setAddOpen(false);
    setEmailInput("");
    setAddError("");
    setInviteResult(null);
    setCopyDone(false);
  };

  const handleAddFriend = async () => {
    const email = emailInput.trim().toLowerCase();
    if (!email) return;
    setAdding(true);
    setAddError("");
    try {
      const res = await fetch("/api/friends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = await res.json();
      if (!res.ok) {
        setAddError(data.error || "Failed to add friend");
        hapticError();
        return;
      }
      const friend = data.friend as FriendProfile;
      setFriends((prev) => sortFriends([...prev, friend]));
      hapticSuccess();

      if (friend.is_pending) {
        // Keep the drawer open so the invite text can be copied.
        toast.success("Added as pending");
        if (data.inviteText) {
          setInviteResult({ email: friend.email, inviteText: data.inviteText });
        } else {
          closeAddDrawer();
        }
      } else {
        toast.success("Friend added");
        closeAddDrawer();
      }
    } catch {
      setAddError("Failed to add friend");
      hapticError();
    } finally {
      setAdding(false);
    }
  };

  const handleCopyResultInvite = async () => {
    if (!inviteResult) return;
    try {
      await navigator.clipboard.writeText(inviteResult.inviteText);
      setCopyDone(true);
      hapticSuccess();
    } catch {
      toast.error("Could not copy to clipboard");
    }
  };

  // Called straight from the click so iOS keeps the user gesture.
  const handleCopyPendingInvite = (friend: FriendProfile) => {
    setCopyingId(friend.id);
    copyTextAsync(async () => {
      const res = await fetch(`/api/friends/${friend.id}/invite`, {
        method: "POST",
      });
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
      .finally(() => setCopyingId(null));
  };

  const handleRemoveFriend = async () => {
    if (!friendToDelete) return;
    const friend = friendToDelete;
    const prev = friends;
    setRemoving(true);
    setFriends((cur) => cur.filter((f) => f.id !== friend.id));
    try {
      const res = await fetch(`/api/friends/${friend.id}`, {
        method: "DELETE",
      });
      if (!res.ok) {
        setFriends(prev);
        hapticError();
        toast.error("Failed to remove friend");
        return;
      }
      hapticSuccess();
      toast.success("Friend removed");
    } catch {
      setFriends(prev);
      hapticError();
      toast.error("Failed to remove friend");
    } finally {
      setRemoving(false);
      setFriendToDelete(null);
    }
  };

  return (
    <div className="flex flex-col">
      <PageHeader
        icon={<Users size={18} />}
        title="Friends"
        action={
          <button
            onClick={() => setAddOpen(true)}
            aria-label="Add friend"
            className="flex h-8 w-8 items-center justify-center rounded-lg border-2 border-ink bg-primary hover:bg-primary-hover transition-colors duration-150"
          >
            <UserPlus size={18} />
          </button>
        }
      />

      <div className="flex flex-col gap-3 p-4">
        {loading ? (
          <>
            <SkeletonCard />
            <SkeletonCard />
            <SkeletonCard />
          </>
        ) : friends.length === 0 ? (
          <EmptyState
            icon={Users}
            message="No friends yet"
            subtext="Add friends to quickly invite them to groups"
            actionLabel="+ Add Friend"
            onAction={() => setAddOpen(true)}
          />
        ) : (
          friends.map((f) =>
            f.is_pending ? (
              <Card key={f.id} className="flex items-center gap-3">
                <GhostAvatar />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{f.email}</p>
                  <p className="text-xs text-ink-muted truncate">
                    Hasn&apos;t signed up yet
                  </p>
                </div>
                <span className="shrink-0 text-xs font-semibold text-ink/50 bg-ink/8 px-2 py-0.5 rounded border border-ink/20">
                  Pending
                </span>
                <button
                  onClick={() => handleCopyPendingInvite(f)}
                  disabled={copyingId === f.id}
                  aria-label="Copy invite link"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink hover:bg-surface-alt transition-colors duration-150 disabled:opacity-50"
                >
                  {copyingId === f.id ? (
                    <Loader2 size={14} className="animate-spin" />
                  ) : (
                    <Link2 size={14} />
                  )}
                </button>
                <button
                  onClick={() => setFriendToDelete(f)}
                  aria-label="Remove friend"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-negative/10 text-negative hover:bg-negative/20 transition-colors duration-150"
                >
                  <Trash2 size={14} />
                </button>
              </Card>
            ) : (
              <Card key={f.id} className="flex items-center gap-3">
                <Avatar
                  userId={f.id}
                  name={f.full_name}
                  color={f.avatar_color}
                />
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium truncate">{f.full_name}</p>
                  <p className="text-xs text-ink-muted truncate">{f.email}</p>
                </div>
                <button
                  onClick={() => setFriendToDelete(f)}
                  aria-label="Remove friend"
                  className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-negative/10 text-negative hover:bg-negative/20 transition-colors duration-150"
                >
                  <Trash2 size={14} />
                </button>
              </Card>
            ),
          )
        )}
      </div>

      <Drawer open={addOpen} onClose={closeAddDrawer} title="Add Friend">
        <div className="flex flex-col gap-4">
          {inviteResult ? (
            <div className="rounded-lg border-2 border-ink bg-surface-alt shadow-[4px_4px_0px_#0D0D0D] p-4 flex flex-col gap-3">
              <div className="flex items-start gap-2 text-sm">
                <Clock size={16} className="text-ink-muted mt-0.5 shrink-0" />
                <span className="text-ink-muted leading-snug">
                  <span className="font-semibold text-ink">
                    {inviteResult.email}
                  </span>{" "}
                  hasn&apos;t signed up yet — added as pending. Send them the
                  invite so they can join.
                </span>
              </div>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={handleCopyResultInvite}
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
                <Button variant="ghost" onClick={closeAddDrawer}>
                  Done
                </Button>
              </div>
            </div>
          ) : (
            <>
              <Input
                ref={inputRef}
                label="Email address"
                type="email"
                placeholder="friend@example.com"
                value={emailInput}
                onChange={(e) => {
                  setEmailInput(e.target.value);
                  setAddError("");
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !adding && emailInput.trim()) {
                    handleAddFriend();
                  }
                }}
                error={addError}
              />
              <p className="-mt-2 text-xs text-ink-muted">
                Not on SplitMate yet? They&apos;ll be added as pending and you
                get an invite link to send them.
              </p>
              <Button
                variant="primary"
                fullWidth
                onClick={handleAddFriend}
                disabled={adding || !emailInput.trim()}
                className="flex items-center justify-center gap-2"
              >
                {adding ? (
                  <>
                    <Loader2 size={16} className="animate-spin" />
                    Adding...
                  </>
                ) : (
                  "Add"
                )}
              </Button>
            </>
          )}
        </div>
      </Drawer>

      <Drawer
        open={!!friendToDelete}
        onClose={() => setFriendToDelete(null)}
        title="Remove Friend"
      >
        <div className="flex flex-col gap-4">
          <p className="text-sm text-ink-muted">
            Are you sure you want to remove{" "}
            <span className="font-semibold text-ink">
              {friendToDelete?.full_name}
            </span>{" "}
            from your friends list?
            {friendToDelete?.is_pending &&
              " Their invite link will stop working."}
          </p>
          <Button
            variant="danger"
            fullWidth
            onClick={handleRemoveFriend}
            disabled={removing}
            className="flex items-center justify-center gap-2"
          >
            {removing ? (
              <>
                <Loader2 size={16} className="animate-spin" />
                Removing...
              </>
            ) : (
              "Remove"
            )}
          </Button>
          <Button
            variant="secondary"
            fullWidth
            onClick={() => setFriendToDelete(null)}
          >
            Cancel
          </Button>
        </div>
      </Drawer>
    </div>
  );
}
