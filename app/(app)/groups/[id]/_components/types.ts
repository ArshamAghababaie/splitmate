export type Member = {
  id: string;
  fullName: string | null;
  email: string;
  avatarColor: string | null;
  isPending: boolean;
};

export type ExpenseSplit = {
  userId: string | null;
  pendingMemberId: string | null;
  isPending: boolean;
  amountOwed: number;
  email?: string | null;
};

export type Expense = {
  id: string;
  amount_toman: number;
  description: string;
  expense_date: string;
  created_by?: string;
  paid_by?: string | null;
  pending_paid_by?: string | null;
  category_id?: string;
  group_id?: string;
  categories: { name: string; icon: string } | null;
  payer: {
    id: string;
    fullName: string | null;
    email: string | null;
    avatarColor: string | null;
    isPending: boolean;
  } | null;
  expense_splits: ExpenseSplit[];
};

export type DebtItem = {
  fromUser: string;
  toUser: string;
  amountToman: number;
  fromIsPending: boolean;
  fromEmail?: string;
  toIsPending: boolean;
  toEmail?: string;
  hasHistory?: boolean;
  fromUserProfile: { full_name: string; avatar_color: string | null } | null;
  toUserProfile: { full_name: string; avatar_color: string | null } | null;
};

export type GroupResponse = {
  group: {
    id: string;
    name: string;
    createdBy: string;
    createdAt: string;
  };
  members: Member[];
};

/** The slice of a group the page works with (and edits optimistically). */
export type GroupView = {
  name: string;
  createdBy: string;
  members: Member[];
};

export type SetGroup = (
  update: (prev: GroupView | null) => GroupView | null,
) => void;

export type BalanceMode = "detailed" | "simplified";
