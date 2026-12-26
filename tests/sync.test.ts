import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { addDueRepeats, FinanceDb, save, setDeleted } from '../src/db';
import { syncOnce } from '../src/sync/engine';
import { SheetsClient } from '../src/sync/sheets';
import { FakeGoogle } from './fakeGoogle';

let google: FakeGoogle, phone: FinanceDb, laptop: FinanceDb, n = 0;
const sync = async (db: FinanceDb) => {
  const c = new SheetsClient('t', google.fetch);
  return syncOnce(db, c, await c.open());
};
const base = { date: '2026-12-24', kind: 'expense' as const, amount: 4620, currency: 'GBP' as const, category: 'expense-groceries', accountId: 'uk', note: 'Food', toAccountId: '', toAmount: 0, repeatId: '' };

beforeEach(() => {
  google = new FakeGoogle();
  phone = new FinanceDb(`phone${++n}`);
  laptop = new FinanceDb(`laptop${n}`);
});

describe('syncing two devices through one Sheet', () => {
  it('carries an entry from phone to laptop, then settles', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    await sync(laptop);
    expect(await laptop.entries.get('a')).toEqual(await phone.entries.get('a'));
    expect(google.files).toHaveLength(1);
    expect(google.files[0].tabs.Entries[1]).toContain(46.2);
    expect(await sync(phone)).toEqual({ received: 0, sent: 0 });
    expect(await sync(laptop)).toEqual({ received: 0, sent: 0 });
    expect(google.files[0].tabs.Accounts).toHaveLength(4); // heading + 3, not doubled
  });

  it('keeps the latest edit', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    await sync(laptop);
    await save('entries', { id: 'a', ...base, amount: 100 }, false, phone);
    await save('entries', { id: 'a', ...base, amount: 200 }, false, laptop);
    await laptop.entries.update('a', { updatedAt: Date.now() + 5000 });
    await sync(laptop);
    await sync(phone);
    expect((await phone.entries.get('a'))!.amount).toBe(200);
    expect(google.files[0].tabs.Entries).toHaveLength(2);
  });

  it('syncs deletes, and does not bring entries back', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    await sync(laptop);
    await setDeleted('entries', 'a', true, laptop);
    await sync(laptop);
    await sync(phone);
    expect((await phone.entries.get('a'))!.deleted).toBe(true);
  });

  it('adds a monthly repeat once when both devices are offline, and a delete sticks', async () => {
    const { date: _d, repeatId: _r, ...m } = base;
    await save('repeats', { id: 'rent', ...m, start: '2026-12-01', day: 1 }, false, phone);
    await sync(phone);
    await sync(laptop);
    await addDueRepeats(phone, '2026-12-26');
    await addDueRepeats(laptop, '2026-12-26');
    await setDeleted('entries', 'r_rent_2026-12', true, phone);
    await sync(laptop);
    await sync(phone);
    await sync(laptop);
    expect(await laptop.entries.count()).toBe(1);
    expect((await laptop.entries.toArray())[0].deleted).toBe(true);
    expect(await addDueRepeats(laptop, '2026-12-26')).toBe(0);
  });

  it('accepts a hand edit in the Sheet and moved or extra columns', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    const tab = google.files[0].tabs.Entries;
    tab[0].unshift('Mine');
    tab[1].unshift('keep me');
    tab[1][tab[0].indexOf('Amount')] = 50;
    await sync(phone);
    expect((await phone.entries.get('a'))!.amount).toBe(5000);
    await save('entries', { id: 'a', ...base, amount: 7000 }, false, phone);
    await sync(phone);
    expect(tab[1][0]).toBe('keep me');
    expect(tab[1][tab[0].indexOf('Amount')]).toBe(70);
  });

  it('repairs a broken row and refuses to guess when a column is gone', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    const tab = google.files[0].tabs.Entries;
    tab[1][tab[0].indexOf('Amount')] = 'oops';
    await sync(phone);
    expect(tab[1][tab[0].indexOf('Amount')]).toBe(46.2);
    tab[0][tab[0].indexOf('Amount')] = 'Renamed';
    await expect(sync(phone)).rejects.toThrow('missing the column "Amount"');
    expect((await phone.entries.get('a'))!.amount).toBe(4620);
  });

  it('stores notes as plain text and keeps data when Google fails', async () => {
    await save('entries', { id: 'a', ...base, note: '=IMPORTXML("x")' }, false, phone);
    google.fail = 503;
    await expect(sync(phone)).rejects.toThrow('safe on this device');
    google.fail = 401;
    await expect(sync(phone)).rejects.toMatchObject({ status: 401 });
    google.fail = null;
    await sync(phone);
    await sync(laptop);
    expect((await laptop.entries.get('a'))!.note).toBe('=IMPORTXML("x")');
  });
});
