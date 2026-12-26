import type { Currency } from './types';

export const symbol = (c: Currency) => (c === 'GBP' ? '£' : '₹');

/** What may be typed so far, for example "12." on the way to "12.50". */
export const isTypable = (text: string) => /^\d{0,9}(\.\d{0,2})?$/.test(text);

/** Reads "1,250.50" as 125050. Returns null when it is not a valid amount. */
export function parseAmount(text: string): number | null {
  const m = /^(\d{1,9})(?:\.(\d{0,2}))?$|^\.(\d{1,2})$/.exec(text.replace(/[,\s]/g, ''));
  if (!m) return null;
  return Number(m[1] ?? 0) * 100 + Number((m[2] ?? m[3] ?? '').padEnd(2, '0'));
}

export function toText(minor: number): string {
  const whole = Math.trunc(minor / 100);
  const rest = minor % 100;
  return rest ? `${whole}.${String(rest).padStart(2, '0')}` : String(whole);
}

/** Adds separators to a half-typed amount, keeping any trailing point. */
export function groupTyped(text: string, currency: Currency): string {
  if (!text) return '';
  const [whole, rest] = text.split('.');
  const grouped = Number(whole || 0).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-GB');
  return rest === undefined ? grouped : `${grouped}.${rest}`;
}

/** Pounds show pence. Rupees show paise only when there are some. */
export function format(minor: number, currency: Currency, opts: { short?: boolean } = {}): string {
  const abs = Math.abs(minor);
  const digits = opts.short ? 0 : currency === 'INR' && abs % 100 === 0 ? 0 : 2;
  const text = (abs / 100).toLocaleString(currency === 'INR' ? 'en-IN' : 'en-GB', {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
  return `${minor < 0 ? '−' : ''}${symbol(currency)}${text}`;
}

/** rate = rupees for one pound. */
export function convert(minor: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return minor;
  return Math.round(from === 'GBP' ? minor * rate : minor / rate);
}
