import type { TableName, Tables } from '../db';
import { isDate } from '../lib/periods';
import type { Currency, Kind, Rec } from '../lib/types';

export type Cell = string | number | boolean | null;
type ColType = 'text' | 'money' | 'number' | 'yesno';
interface Tab {
  title: string;
  /** [heading in the Sheet, field in the app, type] */
  cols: [string, string, ColType][];
  valid: (r: any) => boolean;
}

const cur = (c: unknown): c is Currency => c === 'GBP' || c === 'INR';
const kind = (k: unknown): k is Kind => k === 'expense' || k === 'income' || k === 'transfer';
const money = (r: any) => kind(r.kind) && cur(r.currency) && r.amount > 0 && !!r.accountId;
const moneyCols: Tab['cols'] = [
  ['Type', 'kind', 'text'], ['Amount', 'amount', 'money'], ['Currency', 'currency', 'text'], ['Category', 'category', 'text'],
  ['Account', 'accountId', 'text'], ['Note', 'note', 'text'], ['To account', 'toAccountId', 'text'], ['Amount received', 'toAmount', 'money'],
];

const defs: Record<TableName, Tab> = {
  entries: { title: 'Entries', cols: [['Date', 'date', 'text'], ...moneyCols, ['Repeat', 'repeatId', 'text']], valid: (r) => money(r) && isDate(r.date) },
  accounts: { title: 'Accounts', cols: [['Name', 'name', 'text'], ['Currency', 'currency', 'text'], ['Debit card', 'debitCard', 'yesno'], ['Order', 'order', 'number']], valid: (r) => !!r.name && cur(r.currency) },
  categories: { title: 'Categories', cols: [['Name', 'name', 'text'], ['Type', 'kind', 'text'], ['Order', 'order', 'number']], valid: (r) => !!r.name && (r.kind === 'expense' || r.kind === 'income') },
  budgets: { title: 'Budgets', cols: [['Category', 'category', 'text'], ['Currency', 'currency', 'text'], ['Limit', 'limit', 'money']], valid: (r) => !!r.category && cur(r.currency) && r.limit >= 0 },
  repeats: { title: 'Repeats', cols: [['Starts', 'start', 'text'], ['Day', 'day', 'number'], ...moneyCols], valid: (r) => money(r) && isDate(r.start) && r.day >= 1 && r.day <= 31 },
  settings: { title: 'Settings', cols: [['Value', 'value', 'text']], valid: () => true },
  loans: { title: 'Loans', cols: [['Lent to', 'person', 'text'], ['Date', 'date', 'text'], ['Amount', 'amount', 'money'], ['Currency', 'currency', 'text'], ['Account', 'accountId', 'text'], ['Reason', 'note', 'text']], valid: (r) => !!r.person.trim() && isDate(r.date) && r.amount > 0 && cur(r.currency) },
  paybacks: { title: 'Paybacks', cols: [['Loan', 'loanId', 'text'], ['Date', 'date', 'text'], ['Amount', 'amount', 'money'], ['Account', 'accountId', 'text']], valid: (r) => !!r.loanId && isDate(r.date) && r.amount > 0 },
  cardLooks: { title: 'CardLooks', cols: [['Colour', 'colour', 'text']], valid: (r) => !!r.colour },
  balances: { title: 'Balances', cols: [['From date', 'date', 'text'], ['Balance', 'amount', 'money']], valid: (r) => isDate(r.date) },
};
const shared = { before: [['ID', 'id', 'text']], after: [['Edited', 'updatedAt', 'number'], ['Deleted', 'deleted', 'yesno']] } as const;

export const tabs = Object.fromEntries(
  Object.entries(defs).map(([k, t]) => [k, { ...t, cols: [...shared.before, ...t.cols, ...shared.after] }]),
) as Record<TableName, Tab>;

export const headings = (name: TableName) => tabs[name].cols.map(([h]) => h);

/** One row in the order the Sheet has its columns. Columns the app does not know are left alone (null). */
export function toRow(name: TableName, record: Rec, header: string[]): Cell[] {
  const byHeading = new Map(tabs[name].cols.map(([h, field, type]) => [h, { field, type }]));
  return header.map((h) => {
    const col = byHeading.get(h);
    if (!col) return null;
    const v = (record as any)[col.field];
    if (col.type === 'money') return v / 100;
    if (col.type === 'yesno') return v ? 'yes' : '';
    return v;
  });
}

/** Reads a row. Returns null when it could not be a real record, for example after a slip while editing the Sheet. */
export function fromRow<K extends TableName>(name: K, row: Cell[], header: string[]): Tables[K] | null {
  const out: Record<string, unknown> = {};
  for (const [h, field, type] of tabs[name].cols) {
    const v = row[header.indexOf(h)] ?? '';
    if (type === 'text') out[field] = String(v);
    else if (type === 'yesno') out[field] = v === true || /^(yes|true)$/i.test(String(v));
    else {
      const n = v === '' ? 0 : Number(v);
      if (!Number.isFinite(n)) return null;
      out[field] = type === 'money' ? Math.round(n * 100) : n;
    }
  }
  return out.id && tabs[name].valid(out) ? (out as unknown as Tables[K]) : null;
}

export const sameRecord = (name: TableName, a: Rec, b: Rec) =>
  tabs[name].cols.every(([, f]) => (a as any)[f] === (b as any)[f]);
