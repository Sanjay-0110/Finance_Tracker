import { expect, it } from 'vitest';
import { nicknameProblem } from '../src/lib/accounts';
import { activity, figures } from '../src/lib/analytics';
import { loanLines } from '../src/lib/loans';
import { colourOf, colours } from '../src/lib/looks';
import { totals } from '../src/lib/summary';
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
  const uk = figures(entries, '2026-12', 1, 120, { id: 'uk', currency: 'GBP' });
  expect(uk).toMatchObject({ spent: 100000, income: 245000, before: 120000, saved: 20000 });
  expect(uk.categories.map((c) => [c.id, c.sum, c.share])).toEqual([['rent', 85000, 0.85], ['food', 15000, 0.15]]);
  expect(uk.months.map((m) => m.sum)).toEqual([0, 0, 0, 0, 120000, 100000]);
  const india = figures(entries, '2026-12', 1, 120, { id: 'india', currency: 'INR' });
  expect(india).toMatchObject({ spent: 1200000, income: 0, saved: -1200000 });
});

it('shows all cards together in pounds, matching Overview', () => {
  const all = figures(entries, '2026-12', 1, 120);
  expect(all.spent).toBe(100000 + 5000 + 10000);
  expect(all.spentIn).toEqual(totals(entries, '2026-12', 1).spent);
  expect(all.categories.reduce((s, c) => s + c.share, 0)).toBeCloseTo(1);
});

it('is calm when there is nothing yet', () => {
  expect(figures([], '2026-12', 1, 120)).toMatchObject({ spent: 0, saved: 0, categories: [] });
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
