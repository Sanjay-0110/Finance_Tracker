import { expect, it } from 'vitest';
import { nicknameProblem } from '../src/lib/accounts';
import { activity, categories } from '../src/lib/analytics';
import { sixMonths } from '../src/lib/insights';
import { loanLines } from '../src/lib/loans';
import { colourOf, colours } from '../src/lib/looks';
import { totals, view } from '../src/lib/summary';
import type { Account, Entry } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
let n = 0;
const entry = (x: Partial<Entry>): Entry => ({ id: `e${++n}`, date: '2026-12-10', kind: 'expense', amount: 1000, currency: 'GBP', category: 'food', accountId: 'uk', note: '', toAccountId: '', toAmount: 0, repeatId: '', ...rec, ...x });
const account = (id: string, x: Partial<Account> = {}): Account => ({ id, name: id, currency: 'GBP', debitCard: true, order: 0, ...rec, ...x });

const entries = [
  entry({ amount: 85000, category: 'rent' }), entry({ amount: 15000 }), entry({ amount: 5000, accountId: 'cash' }),
  entry({ kind: 'income', category: 'salary', amount: 245000 }),
  entry({ kind: 'transfer', category: '', amount: 12500, toAccountId: 'india', toAmount: 1500000 }),
  entry({ amount: 1200000, currency: 'INR', accountId: 'india' }),
  entry({ amount: 120000, date: '2026-11-10' }),
];

it('counts only what a card spent itself, and compares it with last month', () => {
  const card = { id: 'uk', currency: 'GBP' } as const;
  const uk = sixMonths(entries, [], '2026-12', 1, 120, card);
  expect(uk[5]).toMatchObject({ out: 100000, in: 245000 });
  expect(uk.map((m) => m.out)).toEqual([0, 0, 0, 0, 120000, 100000]);
  expect(categories(entries, '2026-12', 1, 120, card).map((c) => [c.id, c.sum, c.share])).toEqual([['rent', 85000, 0.85], ['food', 15000, 0.15]]);
  expect(sixMonths(entries, [], '2026-12', 1, 120, { id: 'india', currency: 'INR' })[5]).toMatchObject({ out: 1200000, in: 0 });
});

it('shows all cards together in pounds, matching Overview', () => {
  const all = sixMonths(entries, [], '2026-12', 1, 120)[5];
  expect(all.out).toBe(100000 + 5000 + 10000);
  expect(all.spent).toEqual(view(totals(entries, '2026-12', 1).spent, 'both', 120));
  const by = categories(entries, '2026-12', 1, 120);
  expect(by.reduce((s, c) => s + c.sum, 0)).toBe(all.out);
  expect(by.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
});

it('is calm when there is nothing yet', () => {
  expect(sixMonths([], [], '2026-12', 1, 120)[5]).toMatchObject({ out: 0, in: 0, left: 0 });
  expect(categories([], '2026-12', 1, 120)).toEqual([]);
});

it('lists a transfer on both cards but once overall, with loans and money back', () => {
  const loans = loanLines([{ id: 'l', person: 'Sam', date: '2026-12-01', amount: 5000, currency: 'GBP', accountId: 'uk', note: '', ...rec }], [{ id: 'p', loanId: 'l', date: '2026-12-20', amount: 2000, accountId: 'cash', ...rec }]);
  const kinds = (id?: string) => activity(entries, loans, id).map((a) => a.type);
  expect(activity(entries, loans, 'india').filter((a) => a.type === 'entry' && a.arriving)).toHaveLength(1);
  expect(kinds('uk').filter((k) => k !== 'entry')).toEqual(['loan']);
  expect(kinds('cash')).toEqual(['payback', 'entry']);
  expect(kinds()).toHaveLength(entries.length + 2);
  const dates = activity(entries, loans).map((a) => a.date);
  expect(dates).toEqual([...dates].sort().reverse());
});

it('gives every card a colour, and ignores one it does not know', () => {
  expect(colourOf(account('uk'), [])).toBe('sapphire');
  expect(colourOf(account('uk'), [{ id: 'uk', colour: 'violet', ...rec }])).toBe('violet');
  expect(colourOf(account('uk'), [{ id: 'uk', colour: 'toString', ...rec }])).toBe('sapphire');
  expect(colours).toContain(colourOf(account('new-one'), []));
  expect(colourOf(account('new-one'), [])).toBe(colourOf(account('new-one'), []));
});

it('refuses card numbers and repeated nicknames', () => {
  const all = [account('uk', { name: 'UK account' })];
  expect(nicknameProblem('4929 1234 5678', all)).toContain('card or account number');
  expect(nicknameProblem('uk ACCOUNT', all)).toContain('already');
  expect(nicknameProblem('UK account', all, 'uk')).toBe('');
});
