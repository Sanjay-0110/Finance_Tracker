import { tableNames, type TableName } from '../db';
import { tabs, type Cell } from './schema';

export class SyncError extends Error {
  constructor(message: string, readonly status = 0) {
    super(message);
  }
}

const DRIVE = 'https://www.googleapis.com/drive/v3/files';
const SHEETS = 'https://sheets.googleapis.com/v4/spreadsheets';
export type Fetch = (url: string, init?: RequestInit) => Promise<Response>;

/** The few Google Drive and Sheets calls the app needs. It can only see the file it creates. */
export class SheetsClient {
  constructor(private token: string, private fetcher: Fetch = (u, i) => fetch(u, i)) {}

  private async call(url: string, method = 'GET', body?: unknown): Promise<any> {
    const res = await this.fetcher(url, {
      method,
      headers: { Authorization: `Bearer ${this.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.ok) return res.json();
    if (res.status === 401) throw new SyncError('Google sign-in has expired.', 401);
    if (res.status === 429 || res.status >= 500) throw new SyncError('Google is busy. Your entries are safe on this device, and will sync shortly.', res.status);
    const detail = await res.json().then((j: any) => j?.error?.message as string, () => '');
    throw new SyncError(detail || `Google returned an error (${res.status}).`, res.status);
  }

  /** Finds the app's Sheet or creates it. If two devices each made one, both settle on the oldest. */
  async open(): Promise<string> {
    const q = encodeURIComponent("appProperties has { key='financeTracker' and value='1' } and trashed = false and 'me' in owners");
    const find = async (): Promise<string | undefined> =>
      (await this.call(`${DRIVE}?q=${q}&orderBy=createdTime&pageSize=1&fields=files(id)`)).files?.[0]?.id;
    let id = await find();
    if (!id) {
      const made = await this.call(`${DRIVE}?fields=id`, 'POST', {
        name: 'Finance tracker', mimeType: 'application/vnd.google-apps.spreadsheet', appProperties: { financeTracker: '1' },
      });
      id = (await find()) ?? (made.id as string);
    }
    await this.addMissingTabs(id);
    return id;
  }

  private async addMissingTabs(id: string) {
    const info = await this.call(`${SHEETS}/${id}?fields=sheets.properties(title)`);
    const have = new Set((info.sheets ?? []).map((s: any) => s.properties.title));
    const missing = tableNames.filter((n) => !have.has(tabs[n].title));
    if (!missing.length) return;
    await this.call(`${SHEETS}/${id}:batchUpdate`, 'POST', {
      requests: missing.map((n) => ({ addSheet: { properties: { title: tabs[n].title, gridProperties: { frozenRowCount: 1 } } } })),
    });
  }

  async read(id: string): Promise<Record<TableName, Cell[][]>> {
    const ranges = tableNames.map((n) => `ranges=${tabs[n].title}`).join('&');
    const res = await this.call(`${SHEETS}/${id}/values:batchGet?${ranges}&valueRenderOption=UNFORMATTED_VALUE`);
    return Object.fromEntries(tableNames.map((n, i) => [n, res.valueRanges?.[i]?.values ?? []])) as Record<TableName, Cell[][]>;
  }

  /** RAW means text is stored as typed, so a note can never run as a formula. */
  async write(id: string, data: { range: string; values: Cell[][] }[]) {
    if (data.length) await this.call(`${SHEETS}/${id}/values:batchUpdate`, 'POST', { valueInputOption: 'RAW', data });
  }

  async append(id: string, name: TableName, values: Cell[][]) {
    if (values.length) await this.call(`${SHEETS}/${id}/values/${tabs[name].title}!A1:append?valueInputOption=RAW&insertDataOption=INSERT_ROWS`, 'POST', { values });
  }
}

