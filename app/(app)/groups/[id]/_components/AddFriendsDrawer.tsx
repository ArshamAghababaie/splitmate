"use client";

import { Loader2 } from "lucide-react";
import { Drawer } from "@/components/ui/Drawer";
import { Card } from "@/components/ui/Card";
import { Avatar } from "@/components/ui/Avatar";
import { GhostAvatar } from "@/components/ui/GhostAvatar";
import { Button } from "@/components/ui/Button";
import type { FriendProfile } from "@/types";

type AddFriendsDrawerProps = {
  open: boolean;
  onClose: () => void;
  loading: boolean;
  friends: FriendProfile[];
  addingFriendId: string | null;
  onAdd: (friend: FriendProfile) => void;
};

/** Pick friends who aren't in the group yet. */
export function AddFriendsDrawer({
  open,
  onClose,
  loading,
  friends,
  addingFriendId,
  onAdd,
}: AddFriendsDrawerProps) {
  return (
    <Drawer open={open} onClose={onClose} title="Add from Friends">
      {loading ? (
        <div className="flex items-center justify-center py-8">
          <Loader2 size={24} className="animate-spin text-ink-muted" />
        </div>
      ) : friends.length === 0 ? (
        <p className="text-sm text-ink-muted text-center py-4">
          You have no friends to add yet — go to the Friends tab to add some.
        </p>
      ) : (
        <div className="flex flex-col gap-2 max-h-96 overflow-y-auto px-1 py-1">
          {friends.map((f) => (
            <Card key={f.id} className="flex items-center gap-3">
              {f.is_pending ? (
                <GhostAvatar />
              ) : (
                <Avatar userId={f.id} name={f.full_name} color={f.avatar_color} />
              )}
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{f.full_name}</p>
                {!f.is_pending && (
                  <p className="text-xs text-ink-muted truncate">{f.email}</p>
                )}
              </div>
              {f.is_pending && (
                <span className="shrink-0 text-xs font-semibold text-ink/50 bg-ink/8 px-2 py-0.5 rounded border border-ink/20">
                  Pending
                </span>
              )}
              <Button
                variant="secondary"
                onClick={() => onAdd(f)}
                disabled={addingFriendId === f.id}
                className="flex items-center justify-center gap-1.5 shrink-0 px-3 py-1.5 text-xs"
              >
                {addingFriendId === f.id ? (
                  <Loader2 size={14} className="animate-spin" />
                ) : (
                  "Add"
                )}
              </Button>
            </Card>
          ))}
        </div>
      )}
    </Drawer>
  );
}
