import type { Member } from "./types";

/** Success body of `POST /api/groups/[id]/members`. */
export type AddMemberResponse =
  | { status: "added"; member: Omit<Member, "isPending"> }
  | {
      status: "pending";
      pendingMember: { id: string; email: string };
      inviteUrl: string;
      inviteText: string;
    };

/** The member row to add to the cached group after a successful add. */
export function memberFromAddResponse(data: AddMemberResponse): Member | null {
  if (data.status === "added") {
    return { ...data.member, isPending: false };
  }
  if (data.status === "pending") {
    return {
      id: data.pendingMember.id,
      email: data.pendingMember.email,
      fullName: null,
      avatarColor: null,
      isPending: true,
    };
  }
  return null;
}
