import { format } from './money';
import { periodOf } from './periods';
import type { Split } from './summary';
import type { Loan, Payback } from './types';

export interface LoanLine extends Loan {
  paybacks: Payback[];
  paid: number;
  left: number;
}
export interface Person {
  name: string;
  loans: LoanLine[];
  left: Split;
}

const none = (): Split => ({ GBP: 0, INR: 0 });

/** Loans with what has come back. Paybacks whose loan was deleted are ignored. */
export function loanLines(loans: Loan[], paybacks: Payback[]): LoanLine[] {
  const byLoan = new Map<string, Payback[]>();
  for (const p of paybacks) byLoan.set(p.loanId, [...(byLoan.get(p.loanId) ?? []), p]);
  return loans
    .map((l) => {
      const mine = (byLoan.get(l.id) ?? []).sort((a, b) => b.date.localeCompare(a.date));
      const paid = mine.reduce((s, p) => s + p.amount, 0);
      return { ...l, paybacks: mine, paid, left: Math.max(0, l.amount - paid) };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.id.localeCompare(b.id));
}

const key = (name: string) => name.trim().toLowerCase();

/** Groups loans by name, ignoring capitals. People who still owe money come first. */
export function byPerson(lines: LoanLine[]): Person[] {
  const people = new Map<string, Person>();
  for (const l of lines) {
    const p = people.get(key(l.person)) ?? { name: l.person, loans: [], left: none() };
    p.loans.push(l);
    p.left[l.currency] += l.left;
    people.set(key(l.person), p);
  }
  const owes = (p: Person) => (p.left.GBP || p.left.INR ? 0 : 1);
  return [...people.values()].sort((a, b) => owes(a) - owes(b));
}

export function sumLoans(lines: LoanLine[]) {
  const lent = none();
  const paid = none();
  const left = none();
  for (const l of lines) {
    lent[l.currency] += l.amount;
    paid[l.currency] += l.paid;
    left[l.currency] += l.left;
  }
  return { lent, paid, left };
}

/** Money that left your accounts as loans this month, minus what came back. Negative when more came back. */
export function lentInPeriod(lines: LoanLine[], period: string, startDay: number): Split {
  const net = none();
  for (const l of lines) {
    if (periodOf(l.date, startDay) === period) net[l.currency] += l.amount;
    for (const p of l.paybacks) if (periodOf(p.date, startDay) === period) net[l.currency] -= p.amount;
  }
  return net;
}

/** Shows each currency as itself, such as "£472.37 + ₹5,000". */
export const formatSplit = (s: Split) =>
  s.INR && s.GBP ? `${format(s.GBP, 'GBP')} + ${format(s.INR, 'INR')}` : s.INR ? format(s.INR, 'INR') : format(s.GBP, 'GBP');

export const initials = (name: string) => name.trim().split(/\s+/).slice(0, 2).map((w) => [...w][0]?.toUpperCase() ?? '').join('');
