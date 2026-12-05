export type Category = {
  id: string;
  name: string;
  icon: string;
};

export type CategoryGroup = Category & {
  subcategories: Category[];
};

export type Split = {
  userId: string | null;
  pendingMemberId: string | null;
  amountOwed: number;
};

export type ExpenseWithSplits = {
  id: string;
  paidBy: string | null;
  pendingPaidBy: string | null;
  amountToman: number;
  splits: Split[];
};

export type PayerInfo = {
  id: string;
  fullName: string | null;
  email: string | null;
  avatarColor: string | null;
  isPending: boolean;
};

export type Settlement = {
  fromUser: string;
  toUser: string;
  amountToman: number;
};

export type Balance = {
  memberId: string;
  isPending: boolean;
  email?: string;
  net: number;
};

export type Debt = {
  fromMemberId: string;
  fromIsPending: boolean;
  fromEmail?: string;
  toMemberId: string;
  toIsPending: boolean;
  toEmail?: string;
  amountToman: number;
};

export type PendingMember = {
  id: string;
  email: string;
  invitedBy: string;
  createdAt: string;
};

export type GroupMemberWithStatus = {
  id: string;
  email: string;
  fullName: string | null;
  avatarColor: string | null;
  isPending: boolean;
};

export type FriendProfile = {
  /** Profile id, or the pending_members id when `is_pending` is true. */
  id: string;
  /** For pending friends this is their email (they have no name yet). */
  full_name: string;
  email: string;
  avatar_color: string | null;
  /** Invited by email but has not signed up yet. */
  is_pending?: boolean;
};
