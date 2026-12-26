import { parseAmount, toText } from './money';
import { isDate } from './periods';
import type { Account, Category, Currency, Entry, Kind } from './types';

const headings = ['Date', 'Type', 'Amount', 'Currency', 'Category', 'Account', 'Note', 'To account', 'Amount received', 'ID'];

// A leading ' stops spreadsheet apps running text such as "=1+1" as a formula. Import removes it again.
const guard = (s: string) => (/^[=+\-@\t\r']/.test(s) ? `'${s}` : s);
const unguard = (s: string) => (/^'[=+\-@\t\r']/.test(s) ? s.slice(1) : s);
const cell = (s: string) => (/[",\r\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s);

export function toCsv(entries: Entry[], accounts: Account[], categories: Category[]): string {
  const acc = new Map(accounts.map((a) => [a.id, a.name]));
  const cat = new Map(categories.map((c) => [c.id, c.name]));
  const rows = [...entries]
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id))
    .map((e) => [
      e.date, e.kind, toText(e.amount), e.currency, guard(cat.get(e.category) ?? ''), guard(acc.get(e.accountId) ?? ''), guard(e.note),
      guard(acc.get(e.toAccountId) ?? ''), e.kind === 'transfer' ? toText(e.toAmount) : '', e.id,
    ]);
  return '\uFEFF' + [headings, ...rows].map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n';
}

export function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let value = '';
  let quoted = false;
  const s = text.replace(/^\uFEFF/, '');
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (quoted) {
      if (ch !== '"') value += ch;
      else if (s[i + 1] === '"') (value += '"'), i++;
      else quoted = false;
    } else if (ch === '"') quoted = true;
    else if (ch === ',') row.push(value), (value = '');
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(value), rows.push(row), (row = []), (value = '');
    } else value += ch;
  }
  if (value || row.length) row.push(value), rows.push(row);
  return rows;
}

function readDate(text: string): string | null {
  const uk = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(text);
  const iso = uk ? `${uk[3]}-${uk[2].padStart(2, '0')}-${uk[1].padStart(2, '0')}` : text;
  return isDate(iso) ? iso : null;
}

function hash(text: string): string {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    a = Math.imul(a ^ c, 2654435761);
    b = Math.imul(b ^ c, 1597334677);
  }
  return (a >>> 0).toString(36) + (b >>> 0).toString(36);
}

export type NewEntry = Omit<Entry, 'updatedAt' | 'deleted'>;
export interface ImportPlan {
  entries: NewEntry[];
  accounts: Omit<Account, 'updatedAt' | 'deleted'>[];
  categories: Omit<Category, 'updatedAt' | 'deleted'>[];
  skipped: number;
  problems: string[];
}

/** Works out what a CSV file would add, without saving anything. Rows already here are skipped. */
export function planImport(text: string, known: Set<string>, accounts: Account[], categories: Category[], newId: () => string): ImportPlan {
  const plan: ImportPlan = { entries: [], accounts: [], categories: [], skipped: 0, problems: [] };
  const [head = [], ...rows] = parseCsv(text);
  const at = new Map(head.map((h, i) => [h.trim().toLowerCase(), i]));
  const missing = ['Date', 'Type', 'Amount', 'Currency'].filter((h) => !at.has(h.toLowerCase()));
  if (missing.length) {
    plan.problems.push(`The file is missing these columns: ${missing.join(', ')}.`);
    return plan;
  }
  const seen = new Set(known);
  const copies = new Map<string, number>();
  const same = (a: string, b: string) => a.trim().toLowerCase() === b.trim().toLowerCase();

  const accountFor = (name: string, currency: Currency) => {
    const label = name || (currency === 'GBP' ? 'Imported pounds' : 'Imported rupees');
    const found = [...accounts.filter((a) => !a.deleted), ...plan.accounts].find((a) => same(a.name, label) && a.currency === currency);
    if (found) return found.id;
    const made = { id: newId(), name: label, currency, debitCard: false, order: accounts.length + plan.accounts.length };
    plan.accounts.push(made);
    return made.id;
  };
  const categoryFor = (name: string, kind: 'expense' | 'income') => {
    const label = name || 'Other';
    const found = [...categories.filter((c) => !c.deleted), ...plan.categories].find((c) => c.kind === kind && same(c.name, label));
    if (found) return found.id;
    const made = { id: newId(), name: label, kind, order: categories.length + plan.categories.length };
    plan.categories.push(made);
    return made.id;
  };

  rows.forEach((r, i) => {
    if (r.every((v) => !v.trim())) return;
    const get = (h: string) => unguard((r[at.get(h) ?? -1] ?? '').trim());
    const bad = (why: string) => plan.problems.push(`Line ${i + 2}: ${why}`);
    const date = readDate(get('date'));
    const kind = get('type').toLowerCase() as Kind;
    const amount = parseAmount(get('amount').replace(/^[£₹]/, ''));
    const currency = get('currency').toUpperCase() as Currency;
    if (!date) return bad('the date should look like 2026-12-24 or 24/12/2026.');
    if (!['expense', 'income', 'transfer'].includes(kind)) return bad('the type should be expense, income or transfer.');
    if (!amount) return bad('the amount should be a number above zero.');
    if (currency !== 'GBP' && currency !== 'INR') return bad('the currency should be GBP or INR.');

    let id = get('id');
    if (!id) {
      // No ID: build one from the row, so importing the same file twice adds nothing new.
      const key = hash(r.join('\u0001'));
      const n = (copies.get(key) ?? 0) + 1;
      copies.set(key, n);
      id = `csv_${key}_${n}`;
    }
    if (seen.has(id)) return void plan.skipped++;

    let toAccountId = '';
    let toAmount = 0;
    if (kind === 'transfer') {
      const to = get('to account');
      const got = parseAmount(get('amount received').replace(/^[£₹]/, ''));
      const target = accounts.find((a) => !a.deleted && same(a.name, to));
      if (!target || !got) return bad('a transfer needs one of your accounts in "To account" and an "Amount received".');
      toAccountId = target.id;
      toAmount = got;
    }
    seen.add(id);
    plan.entries.push({
      id, date, kind, amount, currency, toAccountId, toAmount, repeatId: '', note: get('note').slice(0, 200),
      category: kind === 'transfer' ? '' : categoryFor(get('category'), kind),
      accountId: accountFor(get('account'), currency),
    });
  });
  return plan;
}
