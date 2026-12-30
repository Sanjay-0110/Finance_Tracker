import { paidWith } from './analytics';
import { movements, type Why } from './balances';
import { lentInPeriod, type LoanLine } from './loans';
import { convert } from './money';
import { addMonths, daysOf, periodOf } from './periods';
import { total, totals, view, type Split } from './summary';
import type { Account, Balance, Currency, Entry, Mode } from './types';

/** The one card being looked at. Without it, everything is counted together in pounds. */
type Card = { id: string; currency: Currency } | undefined;
const modeOf = (card: Card): Mode => card?.currency ?? 'both';

export interface Month {
  key: string;
  income: Split;
  spent: Split;
  in: number;
  out: number;
  /** Lent minus paid back. */
  lent: number;
  /** The same sum as "Left to spend" on Overview: money in, less spending and money lent. */
  left: number;
}

/** The last six months, ending with this one. */
export function sixMonths(entries: Entry[], loans: LoanLine[], now: string, startDay: number, rate: number, card?: Card): Month[] {
  const mine = paidWith(entries, card?.id);
  const on = (id: string) => !card || id === card.id;
  const lentHere = loans.map((l) => ({ ...l, amount: on(l.accountId) ? l.amount : 0, paybacks: l.paybacks.filter((p) => on(p.accountId)) }));
  const show = (s: Split) => view(s, modeOf(card), rate);
  return Array.from({ length: 6 }, (_, i) => {
    const key = addMonths(now, i - 5);
    const t = totals(mine, key, startDay);
    const income = show(t.income);
    const spent = show(t.spent);
    const lent = total(show(lentInPeriod(lentHere, key, startDay)));
    return { key, income, spent, in: total(income), out: total(spent), lent, left: total(income) - total(spent) - lent };
  });
}

/** Out of every 100 that came in, how much was left. Null when nothing came in. */
export const keptShare = (m: Month) => (m.in > 0 ? Math.round((m.left / m.in) * 100) : null);

/** Spending added up day by day through one month. */
export function runningSpend(entries: Entry[], key: string, startDay: number, rate: number, card?: Card): number[] {
  const byDay = new Map<string, Split>();
  for (const e of paidWith(entries, card?.id)) {
    if (e.kind !== 'expense' || periodOf(e.date, startDay) !== key) continue;
    const d = byDay.get(e.date) ?? { GBP: 0, INR: 0 };
    d[e.currency] += e.amount;
    byDay.set(e.date, d);
  }
  const sum: Split = { GBP: 0, INR: 0 };
  return daysOf(key, startDay).map((day) => {
    const d = byDay.get(day);
    if (d) {
      sum.GBP += d.GBP;
      sum.INR += d.INR;
    }
    return total(view(sum, modeOf(card), rate));
  });
}

export interface Source {
  category: string;
  split: Split;
  sum: number;
  share: number;
  accounts: string[];
}

/** Where this month's money came from, biggest first. */
export function sources(entries: Entry[], key: string, startDay: number, rate: number, card?: Card): Source[] {
  const by = new Map<string, { split: Split; accounts: Set<string> }>();
  for (const e of paidWith(entries, card?.id)) {
    if (e.kind !== 'income' || periodOf(e.date, startDay) !== key) continue;
    const s = by.get(e.category) ?? { split: { GBP: 0, INR: 0 }, accounts: new Set<string>() };
    s.split[e.currency] += e.amount;
    s.accounts.add(e.accountId);
    by.set(e.category, s);
  }
  const list = [...by]
    .map(([category, s]) => {
      const split = view(s.split, modeOf(card), rate);
      return { category, split, sum: total(split), share: 0, accounts: [...s.accounts] };
    })
    .filter((s) => s.sum > 0)
    .sort((a, b) => b.sum - a.sum);
  const all = list.reduce((t, s) => t + s.sum, 0);
  return list.map((s) => ({ ...s, share: s.sum / all }));
}

export interface BalanceMonth {
  /** Before anything happened this month. */
  start: number;
  /** At the end of each day, up to today. */
  days: number[];
  now: number;
  /** What changed it so far this month. Together they lead from the start to now. */
  why: Record<Why, number>;
  /** The latest day a balance was typed in. Days before it are worked out backwards from the entries. */
  setOn: string;
}

/**
 * How the balance of some accounts moved this month, or null when none of them has a balance.
 * A bank balance already counted everything before the day it was typed in, so earlier days are found by going backwards.
 */
export function balanceMonth(accounts: Account[], balances: Balance[], entries: Entry[], loans: LoanLine[], today: string, startDay: number, rate: number, currency: Currency): BalanceMonth | null {
  const days = daysOf(periodOf(today, startDay), startDay).filter((d) => d <= today);
  const first = days[0];
  const known = accounts.flatMap((account) => {
    const set = balances.find((b) => b.id === account.id);
    return set ? [{ account, set, list: movements(account.id, entries, loans) }] : [];
  });
  if (!known.length) return null;
  const start: Split = { GBP: 0, INR: 0 };
  const change = new Map<string, Split>();
  const why: Record<Why, Split> = { in: { GBP: 0, INR: 0 }, spent: { GBP: 0, INR: 0 }, lent: { GBP: 0, INR: 0 }, moved: { GBP: 0, INR: 0 } };
  for (const { account: { currency: c }, set, list } of known) {
    start[c] += set.amount;
    for (const m of list) {
      if (m.date >= set.date && m.date < first) start[c] += m.amount;
      if (m.date < set.date && m.date >= first) start[c] -= m.amount;
      if (m.date < first || m.date > today) continue;
      const d = change.get(m.date) ?? { GBP: 0, INR: 0 };
      d[c] += m.amount;
      change.set(m.date, d);
      why[m.why][c] += m.amount;
    }
  }
  const shown = (s: Split) => convert(s.GBP, 'GBP', currency, rate) + convert(s.INR, 'INR', currency, rate);
  const at = { ...start };
  const line = days.map((d) => {
    const c = change.get(d);
    if (c) {
      at.GBP += c.GBP;
      at.INR += c.INR;
    }
    return shown(at);
  });
  return {
    start: shown(start), days: line, now: line[line.length - 1],
    why: { in: shown(why.in), spent: shown(why.spent), lent: shown(why.lent), moved: shown(why.moved) },
    setOn: known.reduce((d, k) => (k.set.date > d ? k.set.date : d), ''),
  };
}

/** A round number at or above this one, for the top of a chart. */
export function roundUp(n: number): number {
  if (n <= 0) return 0;
  const p = 10 ** Math.floor(Math.log10(n));
  return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((k) => k * p >= n)! * p;
}
