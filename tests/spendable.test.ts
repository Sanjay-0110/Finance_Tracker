import { expect, it } from 'vitest';
import { countedId, readSettings } from '../src/db';
import { loanLines } from '../src/lib/loans';
import { counted, spendable } from '../src/lib/spendable';
import { total } from '../src/lib/summary';
import type { Account, Balance, Entry, Mode } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
let n = 0;
const entry = (x: Partial<Entry>): Entry => ({ id: `e${++n}`, date: '2027-01-01', kind: 'expense', amount: 368, currency: 'GBP', category: 'food', accountId: 'main', note: '', toAccountId: '', toAmount: 0, repeatId: '', ...rec, ...x });
const account = (id: string, name: string, currency: 'GBP' | 'INR' = 'GBP'): Account => ({ id, name, currency, debitCard: true, order: 0, ...rec });
const accounts = [account('main', 'HSBC Main'), account('save', 'HSBC Savings'), account('rev', 'Revolut'), account('india', 'India account', 'INR')];
const bal = (id: string, amount: number, date = '2026-12-31'): Balance => ({ id, amount, date, ...rec });
const balances = [bal('main', 7774), bal('save', 60000), bal('india', 0)];
const settings = readSettings([]);
const choose = (id: string, value: string) => readSettings([{ id: countedId(id), value, ...rec }]);
const run = (entries: Entry[], { today = '2027-01-01', s = settings, mode = 'both' as Mode, loans = loanLines([], []), b = balances } = {}) => spendable(accounts, b, entries, loans, today, s, mode);

it('starts the month with the money already there, without savings', () => {
  expect(run([entry({})])).toEqual({ start: 7774, in: 0, spent: { GBP: 368, INR: 0 }, lent: 0, moved: 0, now: 7406, elsewhere: 0 });
});

it('counts savings when asked, and leaves out any account you switch off', () => {
  expect(run([entry({})], { s: choose('save', 'yes') })!.now).toBe(67406);
  expect(run([], { s: choose('main', 'no') })!.now).toBe(0);
  expect(counted(account('x', 'Savings pot'), settings)).toBe(false);
  expect(counted(account('x', 'Cash'), settings)).toBe(true);
});

it('carries on into the next month, with or without income', () => {
  const entries = [entry({}), entry({ date: '2027-01-20', kind: 'income', amount: 100000 })];
  const jan = run(entries, { today: '2027-01-31' })!;
  const feb = run(entries, { today: '2027-02-01' })!;
  expect(feb).toMatchObject({ start: jan.now, in: 0, now: jan.now });
  expect(jan.now).toBe(7774 - 368 + 100000);
});

it('always adds up, with loans and money moved', () => {
  const loans = loanLines([{ id: 'l', person: 'Sam', date: '2027-01-01', amount: 1000, currency: 'GBP', accountId: 'main', note: '', ...rec }], []);
  const entries = [entry({}), entry({ kind: 'transfer', amount: 2000, toAccountId: 'save', toAmount: 2000 }), entry({ kind: 'transfer', amount: 1200, toAccountId: 'india', toAmount: 144000 }), entry({ accountId: 'india', currency: 'INR', amount: 12000 })];
  const s = run(entries, { loans })!;
  expect(s).toMatchObject({ lent: -1000, moved: -2000, spent: { GBP: 368, INR: 100 } });
  expect(s.start + s.in - total(s.spent) + s.lent + s.moved).toBe(s.now);
  expect(run(entries, { loans, mode: 'INR' })).toMatchObject({ moved: 144000, now: 132000 });
});

it('says what was spent from accounts that are not counted', () => {
  expect(run([entry({}), entry({ accountId: 'rev', amount: 500 })])).toMatchObject({ elsewhere: 500, now: 7406 });
});

it('needs the balance of at least one counted account', () => {
  expect(run([entry({})], { b: [] })).toBeNull();
  expect(run([entry({})], { b: [bal('save', 60000)] })).toBeNull();
});

it('can go below zero', () => {
  expect(run([entry({ amount: 9000 })])!.now).toBe(-1226);
});
