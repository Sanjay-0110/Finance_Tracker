/** A period is one budget month, named by the calendar month it starts in, such as "2026-12". */
const pad = (n: number) => String(n).padStart(2, '0');
const split = (key: string) => key.split('-').map(Number) as [number, number];

export const daysIn = (key: string) => {
  const [y, m] = split(key);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
};

export const today = (now = new Date()) => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;

export function isDate(text: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
  const [y, m, d] = text.split('-').map(Number);
  return y >= 1970 && m >= 1 && m <= 12 && d >= 1 && d <= daysIn(text.slice(0, 7));
}

export function addMonths(key: string, n: number): string {
  const [y, m] = split(key);
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

export function periodOf(date: string, startDay: number): string {
  const key = date.slice(0, 7);
  return Number(date.slice(8)) >= startDay ? key : addMonths(key, -1);
}

export function periodEnd(key: string, startDay: number): string {
  if (startDay === 1) return `${key}-${pad(daysIn(key))}`;
  return `${addMonths(key, 1)}-${pad(startDay - 1)}`;
}

/** Every day of a budget month, in order. */
export function daysOf(key: string, startDay: number): string[] {
  const end = periodEnd(key, startDay);
  const out: string[] = [];
  for (let t = Date.parse(`${key}-${pad(startDay)}T00:00:00Z`); !out.length || out[out.length - 1] < end; t += 86_400_000) out.push(new Date(t).toISOString().slice(0, 10));
  return out;
}

const fmt = (date: string, opts: Intl.DateTimeFormatOptions) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', { ...opts, timeZone: 'UTC' });

export const shortDate = (date: string) => fmt(date, { day: 'numeric', month: 'short' });
export const shortMonth = (key: string) => fmt(`${key}-01`, { month: 'short' });

export function periodName(key: string, startDay: number, withYear = false): string {
  if (startDay === 1) return fmt(`${key}-01`, withYear ? { month: 'long', year: 'numeric' } : { month: 'long' });
  const from = `${key}-${pad(startDay)}`;
  const to = periodEnd(key, startDay);
  return `${shortDate(from)} to ${withYear ? fmt(to, { day: 'numeric', month: 'short', year: 'numeric' }) : shortDate(to)}`;
}
