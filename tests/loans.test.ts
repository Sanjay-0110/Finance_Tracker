import { expect, it } from 'vitest';
import { byPerson, formatSplit, initials, lentInPeriod, loanLines, sumLoans } from '../src/lib/loans';
import type { Loan, Payback } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
const loan = (id: string, amount: number, x: Partial<Loan> = {}): Loan => ({ id, person: 'Sam Lee', date: '2026-11-19', amount, currency: 'GBP', accountId: 'uk', note: '', ...rec, ...x });
const back = (id: string, loanId: string, amount: number, date = '2026-12-05'): Payback => ({ id, loanId, amount, date, accountId: 'uk', ...rec });

it('works out balances like the original table', () => {
  const lines = loanLines([loan('a', 70700), loan('b', 3100, { person: ' sam lee' }), loan('c', 1200), loan('d', 3737)], [back('1', 'a', 30000), back('2', 'a', 1500), back('x', 'gone', 999)]);
  expect(lines.find((l) => l.id === 'a')).toMatchObject({ paid: 31500, left: 39200 });
  expect(sumLoans(lines)).toMatchObject({ lent: { GBP: 78737 }, paid: { GBP: 31500 }, left: { GBP: 47237 } });
  expect(byPerson(lines)).toHaveLength(1);
});
it('moves this month only by what was lent or paid back this month', () => {
  const lines = loanLines([loan('old', 70700), loan('new', 5000, { date: '2026-12-10' }), loan('in', 500000, { currency: 'INR', date: '2026-12-11' })], [back('1', 'old', 2000)]);
  expect(lentInPeriod(lines, '2026-12', 1)).toEqual({ GBP: 3000, INR: 500000 });
  expect(lentInPeriod(lines, '2026-11', 1)).toEqual({ GBP: 70700, INR: 0 });
});
it('puts people who still owe first, and shows currencies side by side', () => {
  const lines = loanLines([loan('a', 100, { person: 'Done' }), loan('b', 100, { person: 'Owes', date: '2026-01-01' })], [back('1', 'a', 100)]);
  expect(byPerson(lines).map((p) => p.name)).toEqual(['Owes', 'Done']);
  expect(formatSplit({ GBP: 47237, INR: 500000 })).toBe('£472.37 + ₹5,000');
  expect(initials('Sam Lee')).toBe('SL');
});
