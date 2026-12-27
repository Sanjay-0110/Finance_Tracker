import type { LoanLine } from './loans';
import { addMonths } from './periods';
import { total, totals, view, type Split } from './summary';
import type { Currency, Entry, Mode, Payback } from './types';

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

export interface Figures {
  spent: number;
  spentIn: Split;
  income: number;
  /** Spent last month minus spent this month, so above zero means less this month. */
  saved: number;
  before: number;
  months: { key: string; split: Split; sum: number }[];
  /** Biggest first, with its share of this month's spending. */
  categories: { id: string; split: Split; sum: number; share: number }[];
}

export function figures(entries: Entry[], now: string, startDay: number, rate: number, card?: { id: string; currency: Currency }): Figures {
  const mine = paidWith(entries, card?.id);
  const mode: Mode = card?.currency ?? 'both';
  const show = (s: Split) => view(s, mode, rate);
  const months = Array.from({ length: 6 }, (_, i) => {
    const key = addMonths(now, i - 5);
    const split = show(totals(mine, key, startDay).spent);
    return { key, split, sum: total(split) };
  });
  const t = totals(mine, now, startDay);
  const spent = months[5].sum;
  const before = months[4].sum;
  const categories = [...t.byCategory]
    .map(([id, s]) => ({ id, split: show(s), sum: total(show(s)), share: 0 }))
    .filter((c) => c.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const all = categories.reduce((s, c) => s + c.sum, 0);
  for (const c of categories) c.share = c.sum / all;
  return { spent, spentIn: t.spent, income: total(show(t.income)), saved: before - spent, before, months, categories };
}
