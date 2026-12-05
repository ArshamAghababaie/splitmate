import type {
  Balance,
  Debt,
  ExpenseWithSplits,
  Settlement,
  Split,
} from "../types";

export function calculateBalances(expenses: ExpenseWithSplits[]): Balance[] {
  const nets = new Map<string, number>();

  for (const expense of expenses) {
    const payerMemberId = expense.paidBy ?? expense.pendingPaidBy;
    if (!payerMemberId) continue; // safety guard — should never happen due to CHECK constraint
    nets.set(payerMemberId, (nets.get(payerMemberId) ?? 0) + expense.amountToman);
    for (const split of expense.splits) {
      const memberId = (split.userId ?? split.pendingMemberId)!;
      nets.set(memberId, (nets.get(memberId) ?? 0) - split.amountOwed);
    }
  }

  return Array.from(nets.entries()).map(([memberId, net]) => ({
    memberId,
    net,
    isPending: false,
  }));
}

export function simplifyDebts(balances: Balance[]): Debt[] {
  const creditors: Balance[] = [];
  const debtors: Balance[] = [];

  for (const b of balances) {
    if (b.net > 0) creditors.push({ ...b });
    else if (b.net < 0) debtors.push({ ...b });
  }

  creditors.sort((a, b) => b.net - a.net);
  debtors.sort((a, b) => a.net - b.net);

  const debts: Debt[] = [];
  let ci = 0;
  let di = 0;

  while (ci < creditors.length && di < debtors.length) {
    const creditor = creditors[ci];
    const debtor = debtors[di];
    const payment = Math.min(creditor.net, Math.abs(debtor.net));

    debts.push({
      fromMemberId: debtor.memberId,
      fromIsPending: debtor.isPending,
      fromEmail: debtor.email,
      toMemberId: creditor.memberId,
      toIsPending: creditor.isPending,
      toEmail: creditor.email,
      amountToman: payment,
    });

    creditor.net -= payment;
    debtor.net += payment;

    if (creditor.net === 0) ci++;
    if (debtor.net === 0) di++;
  }

  return debts;
}

// Direct (non-simplified) pairwise ledger: how much each pair of members
// owes each other, based only on expenses/settlements shared between that
// specific pair. Unlike simplifyDebts (which nets everyone's balance against
// the group as a whole to minimize the number of transactions), this keeps
// each relationship independent so "X owes Y" always reflects the actual
// expenses between X and Y, unaffected by a third member's balance.
export function calculatePairwiseGroupDebts(
  expenses: ExpenseWithSplits[],
  settlements: Settlement[],
): Debt[] {
  // key `${a}|${b}` with a < b; value > 0 means b owes a, value < 0 means a owes b
  const net = new Map<string, number>();

  const applyDebt = (debtor: string, creditor: string, amount: number) => {
    if (!debtor || !creditor || debtor === creditor || amount === 0) return;
    const [a, b] = debtor < creditor ? [debtor, creditor] : [creditor, debtor];
    const key = `${a}|${b}`;
    const sign = debtor === b ? 1 : -1;
    net.set(key, (net.get(key) ?? 0) + sign * amount);
  };

  for (const expense of expenses) {
    const payerMemberId = expense.paidBy ?? expense.pendingPaidBy;
    if (!payerMemberId) continue;
    for (const split of expense.splits) {
      const memberId = split.userId ?? split.pendingMemberId;
      if (!memberId) continue;
      applyDebt(memberId, payerMemberId, split.amountOwed);
    }
  }

  for (const s of settlements) {
    // fromUser paid toUser, which reduces how much fromUser owes toUser
    applyDebt(s.toUser, s.fromUser, s.amountToman);
  }

  const debts: Debt[] = [];
  for (const [key, value] of net.entries()) {
    if (value === 0) continue;
    const [a, b] = key.split("|");
    if (value > 0) {
      debts.push({
        fromMemberId: b,
        fromIsPending: false,
        toMemberId: a,
        toIsPending: false,
        amountToman: value,
      });
    } else {
      debts.push({
        fromMemberId: a,
        fromIsPending: false,
        toMemberId: b,
        toIsPending: false,
        amountToman: -value,
      });
    }
  }

  return debts;
}

// Group-wide minimum-transaction settlement: nets every member's overall
// balance against the group as a whole, so a pair's shown debt can be
// reduced (or reassigned) by a third member's balance. Fewer transactions
// to settle, but a given "X owes Y" line doesn't necessarily correspond to
// a real expense between X and Y.
export function calculateSimplifiedGroupDebts(
  expenses: ExpenseWithSplits[],
  settlements: Settlement[],
): Debt[] {
  const settlementExpenses: ExpenseWithSplits[] = settlements.map((s, i) => ({
    id: `settlement-${i}`,
    paidBy: s.fromUser,
    pendingPaidBy: null,
    amountToman: s.amountToman,
    splits: [{ userId: s.toUser, pendingMemberId: null, amountOwed: s.amountToman }],
  }));

  const allExpenses = [...expenses, ...settlementExpenses];
  const balances = calculateBalances(allExpenses);
  return simplifyDebts(balances);
}

export function splitEqually(totalAmount: number, userIds: string[]): Split[] {
  const count = userIds.length;
  const base = Math.floor(totalAmount / count);
  const remainder = totalAmount % count;

  return userIds.map((userId, i) => ({
    userId,
    pendingMemberId: null,
    amountOwed: base + (i < remainder ? 1 : 0),
  }));
}

export function splitByPercentage(
  totalAmount: number,
  percentages: { userId: string; percentage: number }[],
): Split[] {
  const splits: Split[] = percentages.map(({ userId, percentage }) => ({
    userId,
    pendingMemberId: null,
    amountOwed: Math.floor((totalAmount * percentage) / 100),
  }));

  const assigned = splits.reduce((sum, s) => sum + s.amountOwed, 0);
  let remainder = totalAmount - assigned;

  for (let i = 0; i < splits.length && remainder > 0; i++) {
    splits[i].amountOwed += 1;
    remainder--;
  }

  return splits;
}
