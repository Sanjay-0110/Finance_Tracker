import Dexie, { type EntityTable } from 'dexie';
import { today } from './lib/periods';
import { dueEntries } from './lib/repeats';
import type { Account, Balance, Budget, CardLook, Category, Entry, Loan, Payback, Rec, Repeat, Setting, Settings } from './lib/types';

export interface Tables {
  entries: Entry;
  accounts: Account;
  categories: Category;
  budgets: Budget;
  repeats: Repeat;
  settings: Setting;
  loans: Loan;
  paybacks: Payback;
  cardLooks: CardLook;
  balances: Balance;
}

/** A picture chosen for the front of a card. It stays on this device, because a Sheet cannot hold it. */
export interface Picture {
  id: string;
  src: string;
}
export type TableName = keyof Tables;
export const tableNames: TableName[] = ['entries', 'accounts', 'categories', 'budgets', 'repeats', 'settings', 'loans', 'paybacks', 'cardLooks', 'balances'];

export class FinanceDb extends Dexie {
  entries!: EntityTable<Entry, 'id'>;
  accounts!: EntityTable<Account, 'id'>;
  categories!: EntityTable<Category, 'id'>;
  budgets!: EntityTable<Budget, 'id'>;
  repeats!: EntityTable<Repeat, 'id'>;
  settings!: EntityTable<Setting, 'id'>;
  loans!: EntityTable<Loan, 'id'>;
  paybacks!: EntityTable<Payback, 'id'>;
  cardLooks!: EntityTable<CardLook, 'id'>;
  balances!: EntityTable<Balance, 'id'>;
  pictures!: EntityTable<Picture, 'id'>;

  constructor(name = 'finance-tracker') {
    super(name);
    this.version(1).stores({ entries: 'id, date', accounts: 'id', categories: 'id', budgets: 'id', repeats: 'id', settings: 'id' });
    this.version(2).stores({ loans: 'id', paybacks: 'id' });
    this.version(3).stores({ cardLooks: 'id', pictures: 'id' });
    this.version(4).stores({ balances: 'id' });
    // Starting data has fixed ids and updatedAt 0, so two new devices agree and any edit wins.
    this.on('populate', () => {
      const base = { updatedAt: 0, deleted: false };
      this.accounts.bulkAdd([
        { id: 'uk', name: 'UK account', currency: 'GBP', debitCard: true, order: 0, ...base },
        { id: 'india', name: 'India account', currency: 'INR', debitCard: true, order: 1, ...base },
        { id: 'cash', name: 'Cash', currency: 'GBP', debitCard: false, order: 2, ...base },
      ]);
      const cats = (kind: 'expense' | 'income', names: string[]) =>
        names.map((name, order) => ({ id: `${kind}-${name.toLowerCase().replace(/\s+/g, '-')}`, name, kind, order, ...base }));
      this.categories.bulkAdd([
        ...cats('expense', ['Groceries', 'Eating out', 'Transport', 'Bills', 'Shopping', 'Rent', 'Family', 'Health', 'Subscriptions', 'Other']),
        ...cats('income', ['Salary', 'Freelance', 'Gift', 'Refund', 'Interest', 'Other']),
      ]);
      this.settings.bulkAdd([
        { id: 'transfers', value: 'on', ...base },
        { id: 'rate', value: '120', ...base },
        { id: 'monthStart', value: '1', ...base },
      ]);
    });
  }

  rows<K extends TableName>(name: K) {
    return this.table(name) as unknown as EntityTable<Tables[K] & Rec, 'id'>;
  }
}

export const db = new FinanceDb();
export const newId = () => crypto.randomUUID();

const listeners = new Set<() => void>();
export const onLocalChange = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};
const changed = () => listeners.forEach((fn) => fn());

type Draft<K extends TableName> = Omit<Tables[K], 'updatedAt' | 'deleted'>;

/** Saves with a time that is always later than the version it replaces, even if a clock is wrong. */
export async function save<K extends TableName>(name: K, record: Draft<K>, deleted = false, d: FinanceDb = db) {
  await d.transaction('rw', d.table(name), async () => {
    const old = (await d.table(name).get(record.id)) as Rec | undefined;
    await d.table(name).put({ ...record, deleted, updatedAt: Math.max(Date.now(), (old?.updatedAt ?? 0) + 1) });
  });
  changed();
}

export async function setDeleted(name: TableName, id: string, deleted: boolean, d: FinanceDb = db) {
  const old = await d.table(name).get(id);
  if (old) await save(name, old, deleted, d);
}

export async function addDueRepeats(d: FinanceDb = db, on = today()) {
  const added = await d.transaction('rw', d.entries, d.repeats, async () => {
    const known = new Set(await d.entries.toCollection().primaryKeys());
    const due = dueEntries(await d.repeats.toArray(), known, on);
    await d.entries.bulkAdd(due);
    return due.length;
  });
  if (added) changed();
  return added;
}

/** One setting per account says if it counts in "Left to spend". */
export const countedId = (account: string) => `count:${account}`;

export function readSettings(rows: Setting[]): Settings {
  const get = (id: string) => rows.find((r) => r.id === id && !r.deleted)?.value;
  const rate = Number(get('rate'));
  const monthStart = Number(get('monthStart'));
  return {
    transfers: get('transfers') !== 'off',
    rate: rate > 0 && Number.isFinite(rate) ? rate : 120,
    monthStart: Number.isInteger(monthStart) && monthStart >= 1 && monthStart <= 28 ? monthStart : 1,
    counted: Object.fromEntries(rows.filter((r) => !r.deleted && r.id.startsWith(countedId(''))).map((r) => [r.id.slice(countedId('').length), r.value !== 'no'])),
  };
}
