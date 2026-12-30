import type { LoanLine } from './loans';
import { total, totals, view, type Split } from './summary';
import type { Currency, Entry, Payback } from './types';

/** What an account spent and received itself. Leave out the account for everything. */
export const paidWith = (entries: Entry[], account?: string) => (account ? entries.filter((e) => e.accountId === account) : entries);

export type Activity = { id: string; date: string } & (
  | { type: 'entry'; entry: Entry; /** A transfer seen from the account that received it. */ arriving: boolean }
  | { type: 'loan'; loan: LoanLine }
  | { type: 'payback'; loan: LoanLine; payback: Payback }
);

/** Everything that moved money in or out of an account, newest first: entries, transfers, and money lent or paid back. */
export function activity(entries: Entry[], loans: LoanLine[], account?: string): Activity[] {
  const on = (id: string) => !account || id === account;
  const out: Activity[] = [];
  for (const e of entries) {
    const arriving = e.kind === 'transfer' && !!account && e.toAccountId === account && e.accountId !== account;
    if (on(e.accountId) || arriving) out.push({ type: 'entry', id: e.id, date: e.date, entry: e, arriving });
  }
  for (const loan of loans) {
    if (on(loan.accountId)) out.push({ type: 'loan', id: loan.id, date: loan.date, loan });
    for (const p of loan.paybacks) if (on(p.accountId)) out.push({ type: 'payback', id: p.id, date: p.date, loan, payback: p });
  }
  // Sorting keeps the order of things on the same day.
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Where this month's spending went, biggest first, with each category's share. */
export function categories(entries: Entry[], now: string, startDay: number, rate: number, card?: { id: string; currency: Currency }): { id: string; split: Split; sum: number; share: number }[] {
  const list = [...totals(paidWith(entries, card?.id), now, startDay).byCategory]
    .map(([id, s]) => {
      const split = view(s, card?.currency ?? 'both', rate);
      return { id, split, sum: total(split), share: 0 };
    })
    .filter((c) => c.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const all = list.reduce((s, c) => s + c.sum, 0);
  return list.map((c) => ({ ...c, share: c.sum / all }));
}
