import { tableNames, type FinanceDb, type TableName } from '../db';
import type { Rec } from '../lib/types';
import { fromRow, headings, sameRecord, tabs, toRow, type Cell } from './schema';
import { SyncError, type SheetsClient } from './sheets';

/**
 * Brings this device and the Sheet to the same state, one record at a time:
 * the newest edit wins, and when the times match but the contents differ, the Sheet wins.
 * Rows are never removed or reordered, so row numbers stay valid between reading and writing.
 */
export async function syncOnce(db: FinanceDb, client: SheetsClient, sheetId: string) {
  const remote = await client.read(sheetId);
  const updates: { range: string; values: Cell[][] }[] = [];
  const appends: [TableName, Cell[][]][] = [];
  let received = 0;
  let sent = 0;

  for (const name of tableNames) {
    const rows = remote[name];
    let header = (rows[0] ?? []).map(String);
    if (header.every((h) => !h)) {
      if (rows.length > 1) throw new SyncError(`The headings in the "${tabs[name].title}" tab are missing. Undo that change in the Sheet, then try again.`);
      header = headings(name);
      updates.push({ range: `${tabs[name].title}!A1`, values: [header] });
    }
    const lost = headings(name).filter((h) => !header.includes(h));
    if (lost.length) throw new SyncError(`The "${tabs[name].title}" tab is missing the column "${lost[0]}". Undo that change in the Sheet, then try again.`);

    const idCol = header.indexOf('ID');
    const seen = new Map<string, { row: number; rec: Rec | null }>();
    rows.slice(1).forEach((cells, i) => {
      const id = String(cells[idCol] ?? '');
      if (!id) return;
      const rec = fromRow(name, cells, header);
      const before = seen.get(id);
      if (!before || (rec?.updatedAt ?? -1) > (before.rec?.updatedAt ?? -1)) seen.set(id, { row: i + 2, rec });
    });

    const table = db.table<Rec, string>(name);
    const local = await db.transaction('rw', table, async () => {
      const mine = new Map((await table.toArray()).map((r) => [r.id, r]));
      const take = [...seen.values()].flatMap(({ rec }) => {
        if (!rec) return [];
        const own = mine.get(rec.id);
        return !own || rec.updatedAt > own.updatedAt || (rec.updatedAt === own.updatedAt && !sameRecord(name, rec, own)) ? [rec] : [];
      });
      await table.bulkPut(take);
      take.forEach((r) => mine.set(r.id, r));
      received += take.length;
      return mine;
    });

    const fresh: Cell[][] = [];
    for (const rec of local.values()) {
      const there = seen.get(rec.id);
      if (!there) fresh.push(toRow(name, rec, header));
      else if (!there.rec || rec.updatedAt > there.rec.updatedAt) updates.push({ range: `${tabs[name].title}!A${there.row}`, values: [toRow(name, rec, header)] });
      else continue;
      sent++;
    }
    if (fresh.length) appends.push([name, fresh]);
  }

  await client.write(sheetId, updates);
  for (const [name, values] of appends) await client.append(sheetId, name, values);
  return { received, sent };
}
