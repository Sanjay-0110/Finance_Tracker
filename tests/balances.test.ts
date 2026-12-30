import { expect, it } from 'vitest';
import { balanceOf, balanceText, moved, parseBalance, startFrom } from '../src/lib/balances';
import { loanLines } from '../src/lib/loans';
import type { Balance, Entry } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
let n = 0;
const entry = (x: Partial<Entry>): Entry => ({ id: `e${++n}`, date: '2026-12-30', kind: 'expense', amount: 1000, currency: 'GBP', category: 'food', accountId: 'uk', note: '', toAccountId: '', toAmount: 0, repeatId: '', ...rec, ...x });
const today = '2026-12-30';
const set = (id: string, shows: number, entries: Entry[], loans = loanLines([], [])): Balance => ({ ...startFrom(id, shows, entries, loans, today), ...rec });

it('shows exactly what was typed, whatever was entered before', () => {
  const entries = [entry({ date: '2026-12-01', amount: 85000 }), entry({ amount: 4620 }), entry({ kind: 'income', amount: 700 })];
  expect(balanceOf('uk', [set('uk', 215000, entries)], entries, [], today)).toBe(215000);
  expect(balanceOf('uk', [], entries, [], today)).toBeNull();
});

it('moves with spending, income and transfers added later', () => {
  const b = [set('uk', 100000, []), set('india', 5000000, [])];
  const later = [entry({ amount: 2500 }), entry({ kind: 'income', amount: 10000, date: '2027-01-02' }), entry({ kind: 'transfer', amount: 12500, toAccountId: 'india', toAmount: 1500000 })];
  expect(balanceOf('uk', b, later, [], today)).toBe(100000 - 2500 - 12500); // the income has not arrived yet
  expect(balanceOf('uk', b, later, [], '2027-01-02')).toBe(100000 - 2500 - 12500 + 10000);
  expect(balanceOf('india', b, later, [], today)).toBe(6500000);
});

it('leaves out older entries added late, because the bank had already counted them', () => {
  expect(balanceOf('uk', [set('uk', 100000, [])], [entry({ date: '2026-12-28' })], [], today)).toBe(100000);
});

it('follows changes to an entry from the day the balance was set', () => {
  const lunch = entry({ amount: 1000 });
  const b = [set('uk', 100000, [lunch])];
  expect(balanceOf('uk', b, [{ ...lunch, amount: 1500 }], [], today)).toBe(99500);
  expect(balanceOf('uk', b, [], [], today)).toBe(101000);
});

it('counts money lent and paid back on the right accounts', () => {
  const loans = loanLines([{ id: 'l', person: 'Sam', date: today, amount: 5000, currency: 'GBP', accountId: 'uk', note: '', ...rec }], [{ id: 'p', loanId: 'l', date: today, amount: 2000, accountId: 'cash', ...rec }]);
  expect(moved('uk', today, today, [], loans)).toBe(-5000);
  expect(moved('cash', today, today, [], loans)).toBe(2000);
  expect(balanceOf('uk', [set('uk', 9000, [], loans)], [], loans, today)).toBe(9000);
});

it('can go below zero, and reads what people type', () => {
  expect(balanceOf('uk', [set('uk', 500, [])], [entry({ amount: 1000 })], [], today)).toBe(-500);
  expect(['£1,250.50', '-40', '−40.5', '0', '-0', '₹88,400'].map(parseBalance)).toEqual([125050, -4000, -4050, 0, 0, 8840000]);
  expect(['', '-', 'abc', '1.234', '4-0'].map(parseBalance)).toEqual([null, null, null, null, null]);
  expect([balanceText(-1250), balanceText(8840000)]).toEqual(['-12.50', '88400']);
});
