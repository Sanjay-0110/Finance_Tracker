import { expect, it } from 'vitest';
import { balanceOf } from '../src/lib/balances';
import { balanceMonth, keptShare, roundUp, runningSpend, sixMonths, sources } from '../src/lib/insights';
import { lentInPeriod, loanLines } from '../src/lib/loans';
import { daysOf } from '../src/lib/periods';
import { total, totals, view } from '../src/lib/summary';
import type { Account, Balance, Entry } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
let n = 0;
const entry = (x: Partial<Entry>): Entry => ({ id: `e${++n}`, date: '2026-12-10', kind: 'expense', amount: 1000, currency: 'GBP', category: 'food', accountId: 'uk', note: '', toAccountId: '', toAmount: 0, repeatId: '', ...rec, ...x });
const account = (id: string, x: Partial<Account> = {}): Account => ({ id, name: id, currency: 'GBP', debitCard: true, order: 0, ...rec, ...x });
const uk = account('uk');
const india = account('india', { currency: 'INR' });
const cash = account('cash');
const all = [uk, india, cash];
const today = '2026-12-24';

const entries = [
  entry({ date: '2026-12-01', kind: 'income', category: 'salary', amount: 245000 }),
  entry({ date: '2026-12-01', category: 'rent', amount: 85000 }),
  entry({ date: '2026-12-05', kind: 'income', category: 'freelance', amount: 4000000, currency: 'INR', accountId: 'india' }),
  entry({ date: '2026-12-10', amount: 15000 }),
  entry({ date: '2026-12-12', amount: 1200000, currency: 'INR', accountId: 'india' }),
  entry({ date: '2026-12-21', kind: 'transfer', category: '', amount: 12500, toAccountId: 'india', toAmount: 1500000 }),
  entry({ date: '2026-12-29', amount: 7000 }), // later this month
  entry({ date: '2026-11-03', amount: 30000 }), entry({ date: '2026-11-20', amount: 20000 }),
];
const loans = loanLines(
  [{ id: 'l', person: 'Sam', date: '2026-12-08', amount: 5000, currency: 'GBP', accountId: 'uk', note: '', ...rec }],
  [{ id: 'p', loanId: 'l', date: '2026-12-20', amount: 2000, accountId: 'cash', ...rec }],
);
const set = (id: string, date: string, amount: number): Balance => ({ id, date, amount, ...rec });

it('has the same money left as Overview, with money lent taken off', () => {
  const m = sixMonths(entries, loans, '2026-12', 1, 120)[5];
  const t = totals(entries, '2026-12', 1);
  const sum = (s: Parameters<typeof view>[0]) => total(view(s, 'both', 120));
  expect(m.left).toBe(sum(t.income) - sum(t.spent) - sum(lentInPeriod(loans, '2026-12', 1)));
  expect(m).toMatchObject({ in: 245000 + 33333, out: 85000 + 15000 + 7000 + 10000, lent: 3000 });
});

it('keeps each card to its own money, and never counts a transfer', () => {
  expect(sixMonths(entries, loans, '2026-12', 1, 120, uk)[5]).toMatchObject({ in: 245000, out: 107000, lent: 5000, left: 133000 });
  expect(sixMonths(entries, loans, '2026-12', 1, 120, india)[5]).toMatchObject({ in: 4000000, out: 1200000, lent: 0, left: 2800000 });
  expect(sixMonths(entries, loans, '2026-12', 1, 120, cash)[5]).toMatchObject({ in: 0, out: 0, lent: -2000, left: 2000 });
});

it('works out the share kept, and has none when nothing came in', () => {
  const months = sixMonths(entries, [], '2026-12', 1, 120, uk);
  expect(keptShare(months[5])).toBe(56);
  expect(keptShare(months[4])).toBeNull();
});

it('adds spending up day by day, ending on the month total', () => {
  const dec = runningSpend(entries, '2026-12', 1, 120);
  expect(dec).toHaveLength(31);
  expect([dec[0], dec[9], dec[23], dec[30]]).toEqual([85000, 100000, 110000, 117000]);
  expect(runningSpend(entries, '2026-11', 1, 120, uk).filter((_, i) => [1, 2, 19].includes(i))).toEqual([0, 30000, 50000]);
});

it('follows a budget month that starts on another day', () => {
  const days = daysOf('2026-12', 25);
  expect([days[0], days[days.length - 1], days.length]).toEqual(['2026-12-25', '2027-01-24', 31]);
  expect(daysOf('2028-02', 1)).toHaveLength(29);
  expect(runningSpend(entries, '2026-11', 25, 120, uk).at(-1)).toBe(100000);
});

it('shows where money came from', () => {
  const s = sources(entries, '2026-12', 1, 120);
  expect(s.map((x) => [x.category, x.sum, x.accounts])).toEqual([['salary', 245000, ['uk']], ['freelance', 33333, ['india']]]);
  expect(s[0].share + s[1].share).toBeCloseTo(1);
  expect(sources(entries, '2026-12', 1, 120, cash)).toEqual([]);
});

it('ends the balance line on the balance Overview shows, whenever it was set', () => {
  for (const date of ['2026-10-15', '2026-12-01', '2026-12-10', '2026-12-24']) {
    const balances = [set('uk', date, 90000)];
    const b = balanceMonth([uk], balances, entries, loans, today, 1, 120, 'GBP')!;
    expect(b.now).toBe(balanceOf('uk', balances, entries, loans, today));
    expect(b.start + b.why.in + b.why.spent + b.why.lent + b.why.moved).toBe(b.now);
    expect(b.days).toHaveLength(24);
  }
});

it('goes backwards from a balance set part way through the month', () => {
  // The bank showed £1,000 before anything on the 21st, so rent, salary, food and the loan had already happened.
  const b = balanceMonth([uk], [set('uk', '2026-12-21', 100000)], entries, loans, today, 1, 120, 'GBP')!;
  expect(b.start).toBe(100000 - 245000 + 85000 + 15000 + 5000);
  expect([b.days[19], b.days[20]]).toEqual([100000, 87500]);
  expect(b.why).toEqual({ in: 245000, spent: -100000, lent: -5000, moved: -12500 });
});

it('adds up only the accounts that have a balance', () => {
  const balances = [set('uk', '2026-12-01', 100000), set('india', '2026-12-01', 1200000)];
  const b = balanceMonth(all, balances, entries, loans, today, 1, 120, 'GBP')!;
  expect(b.start).toBe(110000);
  expect(b.why.moved).toBe(0); // £125 out and ₹15,000 in are the same money
  expect(balanceMonth([cash], balances, entries, loans, today, 1, 120, 'GBP')).toBeNull();
});

it('rounds the top of a chart up', () => {
  expect([0, 7, 170833, 250000, 250001].map(roundUp)).toEqual([0, 8, 200000, 250000, 300000]);
});
