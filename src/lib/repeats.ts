import { addMonths, daysIn } from './periods';
import type { Entry, Repeat } from './types';

/** The same repeat and month always give the same id, so two devices never add it twice. */
export const repeatEntryId = (repeatId: string, month: string) => `r_${repeatId}_${month}`;

/** Entries that have fallen due and do not exist yet. Deleted ones are in `known`, so they stay deleted. */
export function dueEntries(repeats: Repeat[], known: Set<string>, today: string): Entry[] {
  const out: Entry[] = [];
  for (const r of repeats) {
    if (r.deleted) continue;
    for (let month = r.start.slice(0, 7); month <= today.slice(0, 7); month = addMonths(month, 1)) {
      const date = `${month}-${String(Math.min(r.day, daysIn(month))).padStart(2, '0')}`;
      const id = repeatEntryId(r.id, month);
      if (date < r.start || date > today || known.has(id)) continue;
      const { kind, amount, currency, category, accountId, note, toAccountId, toAmount } = r;
      // updatedAt 1: any real edit or delete, on any device, beats the automatic copy.
      out.push({ id, date, repeatId: r.id, kind, amount, currency, category, accountId, note, toAccountId, toAmount, updatedAt: 1, deleted: false });
    }
  }
  return out;
}
