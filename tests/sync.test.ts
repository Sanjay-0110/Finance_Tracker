import 'fake-indexeddb/auto';
import Dexie from 'dexie';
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

  it('adds the loan tabs to a Sheet made by the older app without touching its other tabs', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await sync(phone);
    const tabs = google.files[0].tabs;
    delete tabs.Loans;
    delete tabs.Paybacks;
    const before = structuredClone(tabs);
    await save('loans', { id: 'l', person: 'Sam', date: '2026-11-19', amount: 70700, currency: 'GBP', accountId: 'uk', note: 'Trip' }, false, phone);
    await save('paybacks', { id: 'p', loanId: 'l', date: '2026-12-01', amount: 31500, accountId: 'uk' }, false, phone);
    await sync(phone);
    for (const name of Object.keys(before)) expect(tabs[name]).toEqual(before[name]);
    await sync(laptop);
    expect(await laptop.loans.toArray()).toEqual(await phone.loans.toArray());
    expect(await laptop.paybacks.toArray()).toEqual(await phone.paybacks.toArray());
    expect(await sync(laptop)).toEqual({ received: 0, sent: 0 });
  });

  it('keeps everything when a device moves up from the first version of the app', async () => {
    const old = new Dexie(`upgrade${n}`);
    old.version(1).stores({ entries: 'id, date', accounts: 'id', categories: 'id', budgets: 'id', repeats: 'id', settings: 'id' });
    await old.table('entries').add({ id: 'a', ...base, updatedAt: 5, deleted: false });
    await old.table('accounts').add({ id: 'mine', name: 'Mine', currency: 'GBP', debitCard: true, order: 0, updatedAt: 5, deleted: false });
    old.close();
    const now = new FinanceDb(`upgrade${n}`);
    expect(await now.entries.get('a')).toMatchObject({ amount: 4620, note: 'Food' });
    expect((await now.accounts.toArray()).map((a) => a.id)).toEqual(['mine']);
    expect(await now.loans.count()).toBe(0);
  });

  it('adds the card colours tab to the Sheet of the app before it, and shares a colour', async () => {
    await save('loans', { id: 'l', person: 'Sam', date: '2026-11-19', amount: 70700, currency: 'GBP', accountId: 'uk', note: 'Trip' }, false, phone);
    await sync(phone);
    const tabs = google.files[0].tabs;
    delete tabs.CardLooks;
    const before = structuredClone(tabs);
    await save('cardLooks', { id: 'uk', colour: 'violet' }, false, phone);
    await phone.pictures.put({ id: 'uk', src: 'data:image/jpeg;base64,PRIVATE' });
    await sync(phone);
    for (const name of Object.keys(before)) expect(tabs[name]).toEqual(before[name]);
    expect(JSON.stringify(tabs)).not.toContain('PRIVATE');
    await sync(laptop);
    expect((await laptop.cardLooks.get('uk'))!.colour).toBe('violet');
    expect(await laptop.pictures.count()).toBe(0);
    expect(await sync(laptop)).toEqual({ received: 0, sent: 0 });
  });

  it('keeps entries and loans when a device moves up from the second version of the app', async () => {
    const old = new Dexie(`second${n}`);
    old.version(1).stores({ entries: 'id, date', accounts: 'id', categories: 'id', budgets: 'id', repeats: 'id', settings: 'id' });
    old.version(2).stores({ loans: 'id', paybacks: 'id' });
    await old.table('entries').add({ id: 'a', ...base, updatedAt: 5, deleted: false });
    await old.table('loans').add({ id: 'l', person: 'Sam', date: '2026-11-19', amount: 70700, currency: 'GBP', accountId: 'uk', note: '', updatedAt: 5, deleted: false });
    old.close();
    const now = new FinanceDb(`second${n}`);
    expect((await now.entries.get('a'))!.amount).toBe(4620);
    expect((await now.loans.get('l'))!.amount).toBe(70700);
    expect(await now.cardLooks.count()).toBe(0);
  });

  it('adds the balances tab to an existing Sheet, and shares a balance below zero', async () => {
    await save('entries', { id: 'a', ...base }, false, phone);
    await save('cardLooks', { id: 'uk', colour: 'violet' }, false, phone);
    await sync(phone);
    const tabs = google.files[0].tabs;
    delete tabs.Balances;
    const before = structuredClone(tabs);
    await save('balances', { id: 'uk', date: '2026-12-30', amount: -4050 }, false, phone);
    await sync(phone);
    for (const name of Object.keys(before)) expect(tabs[name]).toEqual(before[name]);
    expect(tabs.Balances[1]).toContain(-40.5);
    await sync(laptop);
    expect(await laptop.balances.get('uk')).toMatchObject({ date: '2026-12-30', amount: -4050 });
    expect(await sync(laptop)).toEqual({ received: 0, sent: 0 });
  });

  it('keeps everything when a device moves up from the third version of the app', async () => {
    const old = new Dexie(`third${n}`);
    old.version(3).stores({ entries: 'id, date', accounts: 'id', categories: 'id', budgets: 'id', repeats: 'id', settings: 'id', loans: 'id', paybacks: 'id', cardLooks: 'id', pictures: 'id' });
    await old.table('entries').add({ id: 'a', ...base, updatedAt: 5, deleted: false });
    await old.table('cardLooks').add({ id: 'uk', colour: 'violet', updatedAt: 5, deleted: false });
    await old.table('pictures').add({ id: 'uk', src: 'x' });
    old.close();
    const now = new FinanceDb(`third${n}`);
    expect((await now.entries.get('a'))!.amount).toBe(4620);
    expect((await now.cardLooks.get('uk'))!.colour).toBe('violet');
    expect(await now.pictures.count()).toBe(1);
    expect(await now.balances.count()).toBe(0);
  });
});
