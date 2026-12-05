"use client";

import { useEffect, useRef, useState } from "react";
import { Users, UserPlus, Trash2, Loader2 } from "lucide-react";
import { PageHeader } from "@/components/layout/PageHeader";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { EmptyState } from "@/components/ui/EmptyState";
import { SkeletonCard } from "@/components/ui/SkeletonCard";
import { Drawer } from "@/components/ui/Drawer";
import { Input } from "@/components/ui/Input";
import { Button } from "@/components/ui/Button";
import { fetchJSON } from "@/lib/api";
import { useToast } from "@/components/ui/Toast";
import { hapticSuccess, hapticError } from "@/lib/haptics";
import type { FriendProfile } from "@/types";

export default function FriendsPage() {
  const { toast } = useToast();
  const [friends, setFriends] = useState<FriendProfile[]>([]);
  const [loading, setLoading] = useState(true);
  const [addOpen, setAddOpen] = useState(false);
  const [emailInput, setEmailInput] = useState("");
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");
  const [friendToDelete, setFriendToDelete] = useState<FriendProfile | null>(
    null,
  );
  const [removing, setRemoving] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const load = async () => {
    try {
      const data = await fetchJSON<{ friends: FriendProfile[] }>(
        "/api/friends",
      );
      setFriends(data?.friends ?? []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    if (addOpen) {
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [addOpen]);

  const closeAddDrawer = () => {
    setAddOpen(false);
    setEmailInput("");
    setAddError("");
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
      if (!res.ok) {
        const data = await res.json();
        setAddError(data.error || "Failed to add friend");
        hapticError();
        return;
      }
      const data = await res.json();
      setFriends((prev) =>
        [...prev, data.friend].sort((a, b) =>
          a.full_name.localeCompare(b.full_name),
        ),
      );
      hapticSuccess();
      toast.success("Friend added");
      closeAddDrawer();
    } catch {
      setAddError("Failed to add friend");
      hapticError();
    } finally {
      setAdding(false);
    }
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
          friends.map((f) => (
            <Card key={f.id} className="flex items-center gap-3">
              <Avatar userId={f.id} name={f.full_name} color={f.avatar_color} />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{f.full_name}</p>
                <p className="text-xs text-ink-muted truncate">{f.email}</p>
              </div>
              <button
                onClick={() => setFriendToDelete(f)}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border-2 border-ink bg-negative/10 text-negative hover:bg-negative/20 transition-colors duration-150"
              >
                <Trash2 size={14} />
              </button>
            </Card>
          ))
        )}
      </div>

      <Drawer open={addOpen} onClose={closeAddDrawer} title="Add Friend">
        <div className="flex flex-col gap-4">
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
