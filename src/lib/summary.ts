import { convert } from './money';
import { periodOf } from './periods';
import type { Budget, Currency, Entry, Mode } from './types';

export type Split = Record<Currency, number>;
const none = (): Split => ({ GBP: 0, INR: 0 });

/** The currency totals are shown in: "both" is shown in pounds. */
export const shownIn = (mode: Mode): Currency => (mode === 'INR' ? 'INR' : 'GBP');

/** Each currency's share, in the shown currency. Currencies not being viewed count as zero. */
export function view(s: Split, mode: Mode, rate: number): Split {
  if (mode === 'both') return { GBP: s.GBP, INR: convert(s.INR, 'INR', 'GBP', rate) };
  return { ...none(), [mode]: s[mode] };
}
export const total = (s: Split) => s.GBP + s.INR;

/** Transfers move your own money, so they are neither income nor spending. */
export function totals(entries: Entry[], period: string, startDay: number) {
  const income = none();
  const spent = none();
  const byCategory = new Map<string, Split>();
  for (const e of entries) {
    if (e.kind === 'transfer' || periodOf(e.date, startDay) !== period) continue;
    if (e.kind === 'income') {
      income[e.currency] += e.amount;
      continue;
    }
    spent[e.currency] += e.amount;
    const c = byCategory.get(e.category) ?? none();
    c[e.currency] += e.amount;
    byCategory.set(e.category, c);
  }
  const left: Split = { GBP: income.GBP - spent.GBP, INR: income.INR - spent.INR };
  return { income, spent, left, byCategory };
}

export interface BudgetLine {
  category: string;
  spent: Split;
  limit: number;
  over: boolean;
}

/** Categories with a limit in the viewed currency or currencies. */
export function budgetLines(byCategory: Map<string, Split>, budgets: Budget[], mode: Mode, rate: number): BudgetLine[] {
  const limits = new Map<string, Split>();
  for (const b of budgets) {
    if (mode !== 'both' && b.currency !== mode) continue;
    const l = limits.get(b.category) ?? none();
    l[b.currency] += b.limit;
    limits.set(b.category, l);
  }
  return [...limits].map(([category, l]) => {
    const spent = view(byCategory.get(category) ?? none(), mode, rate);
    const limit = total(view(l, mode, rate));
    return { category, spent, limit, over: total(spent) > limit };
  });
}
