import type { Fetch } from '../src/sync/sheets';

/** A small in-memory stand-in for the Google Drive and Sheets calls the app makes. */
export class FakeGoogle {
  files: { id: string; tabs: Record<string, any[][]> }[] = [];
  fail: number | null = null;
  calls: string[] = [];

  fetch: Fetch = async (url, init) => {
    const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    const u = new URL(url);
    const body = init?.body ? JSON.parse(String(init.body)) : null;
    this.calls.push(`${init?.method ?? 'GET'} ${u.pathname}`);
    if (this.fail) return reply({ error: { message: 'nope' } }, this.fail);
    if (u.pathname === '/drive/v3/files') {
      if (init?.method !== 'POST') return reply({ files: this.files.slice(0, 1).map(({ id }) => ({ id })) });
      const file = { id: `sheet${this.files.length + 1}`, tabs: { Sheet1: [] as any[][] } };
      this.files.push(file);
      return reply({ id: file.id });
    }
    const [, id, rest] = /^\/v4\/spreadsheets\/([^/:]+)(.*)$/.exec(decodeURIComponent(u.pathname))!;
    const file = this.files.find((f) => f.id === id);
    if (!file) return reply({ error: { message: 'missing' } }, 404);
    if (!rest) return reply({ sheets: Object.keys(file.tabs).map((title) => ({ properties: { title } })) });
    if (rest === ':batchUpdate') {
      for (const r of body.requests) file.tabs[r.addSheet.properties.title] = [];
      return reply({});
    }
    if (rest === '/values:batchGet') return reply({ valueRanges: u.searchParams.getAll('ranges').map((t) => ({ values: structuredClone(file.tabs[t]) })) });
    if (rest === '/values:batchUpdate') {
      for (const { range, values } of body.data) {
        const [, tab, row] = /^(\w+)!A(\d+)$/.exec(range)!;
        const old = file.tabs[tab][+row - 1] ?? [];
        file.tabs[tab][+row - 1] = values[0].map((v: unknown, i: number) => (v === null ? old[i] ?? '' : v));
      }
      return reply({});
    }
    const append = /^\/values\/(\w+)!A1:append$/.exec(rest);
    if (append) {
      file.tabs[append[1]].push(...body.values.map((r: any[]) => r.map((v) => v ?? '')));
      return reply({});
    }
    throw new Error(`Unexpected call ${url}`);
  };
}
