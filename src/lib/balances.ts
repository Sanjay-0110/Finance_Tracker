import type { LoanLine } from './loans';
import { parseAmount, toText } from './money';
import type { Balance, Entry } from './types';

export type Why = 'in' | 'spent' | 'lent' | 'moved';

/** Every change to an account, in its own currency. Money lent is below zero, and money paid back is above. */
export function movements(account: string, entries: Entry[], loans: LoanLine[]) {
  const out: { date: string; amount: number; why: Why }[] = [];
  for (const e of entries) {
    if (e.accountId === account) out.push({ date: e.date, amount: e.kind === 'income' ? e.amount : -e.amount, why: e.kind === 'income' ? 'in' : e.kind === 'expense' ? 'spent' : 'moved' });
    if (e.kind === 'transfer' && e.toAccountId === account) out.push({ date: e.date, amount: e.toAmount, why: 'moved' });
  }
  for (const l of loans) {
    if (l.accountId === account) out.push({ date: l.date, amount: -l.amount, why: 'lent' });
    for (const p of l.paybacks) if (p.accountId === account) out.push({ date: p.date, amount: p.amount, why: 'lent' });
  }
  return out;
}

/** Everything that went in or out of an account from one day to another, both included. */
export const moved = (account: string, from: string, to: string, entries: Entry[], loans: LoanLine[]) =>
  movements(account, entries, loans).reduce((sum, m) => (m.date >= from && m.date <= to ? sum + m.amount : sum), 0);

/** What is in the account today, or null until its balance has been set once. */
export function balanceOf(account: string, balances: Balance[], entries: Entry[], loans: LoanLine[], today: string): number | null {
  const start = balances.find((b) => b.id === account);
  return start ? start.amount + moved(account, start.date, today, entries, loans) : null;
}

/**
 * The record to keep when the bank shows this amount today. The bank already counts what happened before today,
 * and what is entered for today so far is taken off here, so it is not counted twice.
 */
export const startFrom = (account: string, bankShows: number, entries: Entry[], loans: LoanLine[], today: string) =>
  ({ id: account, date: today, amount: bankShows - moved(account, today, today, entries, loans) });

/** Reads "£1,250.50" or "-40". Returns null when it is not a valid amount. */
export function parseBalance(text: string): number | null {
  const m = /^([-−]?)(.+)$/.exec(text.replace(/[£₹\s]/g, ''));
  const n = m && parseAmount(m[2]);
  return n === null ? null : m![1] && n ? -n : n;
}

export const balanceText = (n: number) => (n < 0 ? '-' : '') + toText(Math.abs(n));
