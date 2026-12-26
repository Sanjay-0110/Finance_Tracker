import { describe, expect, it } from 'vitest';
import { planImport, toCsv } from '../src/lib/csv';
import { convert, format, groupTyped, isTypable, parseAmount, toText } from '../src/lib/money';
import { addMonths, isDate, periodEnd, periodName, periodOf } from '../src/lib/periods';
import { dueEntries, repeatEntryId } from '../src/lib/repeats';
import { budgetLines, total, totals, view } from '../src/lib/summary';
import type { Account, Category, Entry, Repeat } from '../src/lib/types';

const rec = { updatedAt: 1, deleted: false };
const entry = (e: Partial<Entry>): Entry => ({
  id: 'e', date: '2026-12-10', kind: 'expense', amount: 1000, currency: 'GBP', category: 'food', accountId: 'uk', note: '', toAccountId: '', toAmount: 0, repeatId: '', ...rec, ...e,
});

describe('money', () => {
  it('reads amounts exactly', () => {
    expect(['46.20', '46.2', '1,250', '.5', '12.', '0.07', '1.15'].map(parseAmount)).toEqual([4620, 4620, 125000, 50, 1200, 7, 115]);
    expect(['', '.', '1.234', '-5', 'abc', '1e5', '12345678901'].map(parseAmount)).toEqual([null, null, null, null, null, null, null]);
  });
  it('round-trips through text', () => {
    for (const n of [1, 10, 99, 100, 4620, 123456789]) expect(parseAmount(toText(n))).toBe(n);
  });
  it('formats each currency its own way', () => {
    expect(format(245000, 'GBP')).toBe('£2,450.00');
    expect(format(1500000, 'INR')).toBe('₹15,000');
    expect(format(12345678, 'INR')).toBe('₹1,23,456.78');
    expect(format(-4620, 'GBP')).toBe('−£46.20');
    expect(format(170833, 'GBP', { short: true })).toBe('£1,708');
  });
  it('converts both ways', () => {
    expect(convert(12500, 'GBP', 'INR', 120)).toBe(1500000);
    expect(convert(1500000, 'INR', 'GBP', 120)).toBe(12500);
  });
  it('handles typing', () => {
    expect(groupTyped('1500000', 'INR')).toBe('15,00,000');
    expect(groupTyped('12.', 'GBP')).toBe('12.');
    expect(isTypable('12.345')).toBe(false);
  });
});

describe('budget months', () => {
  it('follows the start day', () => {
    expect(periodOf('2026-12-24', 1)).toBe('2026-12');
    expect(periodOf('2026-12-24', 25)).toBe('2026-11');
    expect(periodOf('2027-01-10', 25)).toBe('2026-12');
    expect(periodEnd('2026-12', 25)).toBe('2027-01-24');
    expect(periodEnd('2028-02', 1)).toBe('2028-02-29');
    expect(addMonths('2026-01', -1)).toBe('2025-12');
    expect(periodName('2026-12', 1)).toBe('December');
    expect(periodName('2026-12', 25)).toBe('25 Dec to 24 Jan');
  });
  it('rejects dates that do not exist', () => expect(['2026-02-30', '2026-13-01', '24/12/2026', '2026-12-24'].map(isDate)).toEqual([false, false, false, true]));
});

describe('totals', () => {
  const list = [
    entry({ kind: 'income', amount: 245000 }), entry({ amount: 4620 }), entry({ amount: 1500000, currency: 'INR' }),
    entry({ kind: 'transfer', amount: 12500, toAmount: 1500000 }), entry({ date: '2026-11-30', amount: 99999 }),
  ];
  it('ignores transfers and other months', () => {
    const t = totals(list, '2026-12', 1);
    expect(t.spent).toEqual({ GBP: 4620, INR: 1500000 });
    expect(t.left).toEqual({ GBP: 240380, INR: -1500000 });
    expect(total(view(t.spent, 'both', 120))).toBe(4620 + 12500);
    expect(view(t.spent, 'INR', 120)).toEqual({ GBP: 0, INR: 1500000 });
  });
  it('adds limits together when viewing both', () => {
    const b = { category: 'food', ...rec };
    const [line] = budgetLines(totals(list, '2026-12', 1).byCategory, [{ id: '1', currency: 'GBP', limit: 5000, ...b }, { id: '2', currency: 'INR', limit: 600000, ...b }], 'both', 120);
    expect(line.limit).toBe(10000);
    expect(line.over).toBe(true);
  });
});

describe('monthly repeats', () => {
  const rent: Repeat = { ...entry({ id: 'rent', amount: 85000 }), start: '2026-10-31', day: 31 };
  it('fills in each month once, on the last day when a month is short', () => {
    expect(dueEntries([rent], new Set(), '2026-12-26').map((e) => e.date)).toEqual(['2026-10-31', '2026-11-30']);
    expect(dueEntries([rent], new Set([repeatEntryId('rent', '2026-10'), repeatEntryId('rent', '2026-11')]), '2026-12-30')).toEqual([]);
    expect(dueEntries([{ ...rent, deleted: true }], new Set(), '2026-12-31')).toEqual([]);
  });
});

describe('CSV', () => {
  const accounts: Account[] = [{ id: 'uk', name: 'UK account', currency: 'GBP', debitCard: true, order: 0, ...rec }, { id: 'in', name: 'India account', currency: 'INR', debitCard: true, order: 1, ...rec }];
  const cats: Category[] = [{ id: 'food', name: 'Groceries', kind: 'expense', order: 0, ...rec }];
  let n = 0;
  const plan = (text: string, known = new Set<string>()) => planImport(text, known, accounts, cats, () => `new${++n}`);

  it('comes back exactly as it left', () => {
    const list = [entry({ id: 'a', note: '=1+1, "quoted"\nline' }), entry({ id: 'b', note: "'-hi" }), entry({ id: 'c', kind: 'transfer', category: '', amount: 12500, toAccountId: 'in', toAmount: 1500000 })];
    const csv = toCsv(list, accounts, cats);
    expect(csv).toContain("'=1+1");
    const back = plan(csv);
    expect(back.problems).toEqual([]);
    expect(back.entries).toEqual(list.map(({ updatedAt: _u, deleted: _d, ...e }) => e));
    expect(plan(csv, new Set(['a', 'b', 'c'])).skipped).toBe(3);
  });
  it('gives rows without an ID the same id each time, and keeps genuine duplicates', () => {
    const text = 'Date,Type,Amount,Currency,Category\n24/12/2026,Expense,£5,GBP,Coffee\n24/12/2026,Expense,£5,GBP,Coffee\n';
    const first = plan(text);
    expect(first.entries).toHaveLength(2);
    expect(first.categories).toHaveLength(1);
    expect(plan(text, new Set(first.entries.map((e) => e.id))).entries).toHaveLength(0);
  });
  it('explains bad rows and keeps the good ones', () => {
    const p = plan('Date,Type,Amount,Currency\nyesterday,expense,5,GBP\n2026-12-01,expense,5,USD\n2026-12-01,expense,5,GBP\n');
    expect(p.entries).toHaveLength(1);
    expect(p.problems).toHaveLength(2);
    expect(plan('a,b\n1,2').problems[0]).toContain('missing');
  });
});
