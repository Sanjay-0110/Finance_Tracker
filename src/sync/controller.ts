import { useSyncExternalStore } from 'react';
import { addDueRepeats, db, onLocalChange } from '../db';
import { syncOnce } from './engine';
import { clientId, currentToken, forgetToken, loadGoogle, signIn } from './google';
import { SheetsClient, SyncError } from './sheets';

export type Phase = 'notSetUp' | 'off' | 'waiting' | 'syncing' | 'saved' | 'offline' | 'reconnect' | 'error';
export interface SyncState { phase: Phase; message: string; sheetId: string }

const ON = 'google-connected';
const connected = () => localStorage.getItem(ON) === 'yes';
let state: SyncState = { phase: !clientId ? 'notSetUp' : connected() ? 'reconnect' : 'off', message: '', sheetId: '' };
const watchers = new Set<() => void>();
const set = (next: Partial<SyncState>) => {
  state = { ...state, message: '', ...next };
  watchers.forEach((w) => w());
};
export const useSync = () => useSyncExternalStore((w) => (watchers.add(w), () => void watchers.delete(w)), () => state);

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

export function syncSoon(delay = 1500) {
  if (!clientId || !connected()) return;
  clearTimeout(timer);
  if (state.phase === 'saved') set({ phase: 'waiting' });
  timer = setTimeout(() => void syncNow(), delay);
}

export async function syncNow(): Promise<void> {
  if (!clientId || !connected()) return;
  if (running) {
    again = true;
    return running;
  }
  running = run().finally(() => {
    running = null;
    if (again) {
      again = false;
      syncSoon(500);
    }
  });
  return running;
}

async function run() {
  if (!navigator.onLine) return set({ phase: 'offline' });
  const token = currentToken();
  if (!token) return set({ phase: 'reconnect' });
  set({ phase: 'syncing' });
  try {
    const client = new SheetsClient(token);
    const sheetId = state.sheetId || (await client.open());
    await syncOnce(db, client, sheetId);
    if (!connected()) return;
    set({ phase: 'saved', sheetId });
    await addDueRepeats();
  } catch (e) {
    if (!connected()) return;
    if (e instanceof SyncError && e.status === 401) {
      forgetToken();
      return set({ phase: 'reconnect' });
    }
    if (e instanceof SyncError) {
      if (e.status === 429 || e.status >= 500) syncSoon(30_000);
      return set({ phase: 'error', message: e.message, ...(e.status === 404 ? { sheetId: '' } : {}) });
    }
    if (e instanceof TypeError) return set({ phase: 'offline' });
    console.error(e);
    set({ phase: 'error', message: 'Something went wrong while syncing. Your entries are safe on this device.' });
  }
}

export async function connect() {
  try {
    await signIn();
    localStorage.setItem(ON, 'yes');
    await syncNow();
  } catch (e) {
    set({ phase: connected() ? 'reconnect' : 'off', message: e instanceof Error ? e.message : 'Google sign-in did not work.' });
  }
}

/** Stops syncing on this device only. Google's permission is left alone, because it covers your other devices too. */
export function disconnect() {
  localStorage.removeItem(ON);
  forgetToken();
  clearTimeout(timer);
  set({ phase: 'off', sheetId: '' });
}

export function startSync() {
  const wake = () => {
    if (document.visibilityState !== 'visible') return;
    void addDueRepeats();
    syncSoon(300);
  };
  const stopChanges = onLocalChange(() => syncSoon());
  const offline = () => connected() && set({ phase: 'offline' });
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('online', wake);
  window.addEventListener('offline', offline);
  if (clientId) loadGoogle().catch(() => {});
  wake();
  return () => {
    stopChanges();
    document.removeEventListener('visibilitychange', wake);
    window.removeEventListener('online', wake);
    window.removeEventListener('offline', offline);
  };
}
