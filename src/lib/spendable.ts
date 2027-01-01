import { balanceMonth } from './insights';
import type { LoanLine } from './loans';
import { periodOf } from './periods';
import { shownIn, total, totals, view, type Split } from './summary';
import type { Account, Balance, Currency, Entry, Mode, Settings } from './types';

/** Whether an account's money is for spending. Until you choose, an account with "savings" in its name is not. */
export const counted = (a: Account, settings: Settings) => settings.counted[a.id] ?? !/\bsavings?\b/i.test(a.name);

export interface Spendable {
  /** What was there before anything happened this month. */
  start: number;
  in: number;
  /** Above zero, by the currency it was paid in. */
  spent: Split;
  /** These two are below zero when money went out. */
  lent: number;
  moved: number;
  now: number;
  /** Spent this month from accounts that are not part of this. */
  elsewhere: number;
}

/** The money you can spend now and how this month led to it, or null when no counted account has a balance. */
export function spendable(accounts: Account[], balances: Balance[], entries: Entry[], loans: LoanLine[], today: string, settings: Settings, mode: Mode): Spendable | null {
  const { rate, monthStart } = settings;
  const currency = shownIn(mode);
  const month = (c: Currency) =>
    mode === 'both' || mode === c ? balanceMonth(accounts.filter((a) => a.currency === c && counted(a, settings)), balances, entries, loans, today, monthStart, rate, currency) : null;
  const gbp = month('GBP');
  const inr = month('INR');
  const known = [gbp, inr].filter((m) => m !== null);
  if (!known.length) return null;
  const sum = (pick: (m: (typeof known)[number]) => number) => known.reduce((s, m) => s + pick(m), 0);
  const spent: Split = { GBP: 0 - (gbp?.why.spent ?? 0), INR: 0 - (inr?.why.spent ?? 0) };
  const all = total(view(totals(entries.filter((e) => e.date <= today), periodOf(today, monthStart), monthStart).spent, mode, rate));
  return { start: sum((m) => m.start), in: sum((m) => m.why.in), spent, lent: sum((m) => m.why.lent), moved: sum((m) => m.why.moved), now: sum((m) => m.now), elsewhere: Math.max(0, all - total(spent)) };
}
