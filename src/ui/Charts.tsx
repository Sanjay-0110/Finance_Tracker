import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode } from 'react';
import { keptShare, roundUp, type BalanceMonth, type Month } from '../lib/insights';
import { format, symbol } from '../lib/money';
import { periodName, shortMonth } from '../lib/periods';
import type { Currency } from '../lib/types';

const pct = (n: number) => `${(n * 100).toFixed(2)}%`;
const brief = (n: number, c: Currency) => format(n, c, { short: true });
/** Such as £1.2m or ₹1.2Cr, for amounts too long for a narrow column. */
const tiny = (n: number, c: Currency) => `${n < 0 ? '−' : ''}${symbol(c)}${Intl.NumberFormat(c === 'INR' ? 'en-IN' : 'en-GB', { notation: 'compact', maximumFractionDigits: 1 }).format(Math.abs(n) / 100)}`;
/** Smaller letters when the longest label would not fit its column on a phone. */
const labelSize = (labels: string[]) => {
  const longest = Math.max(...labels.map((l) => l.length));
  return longest > 8 ? 11 : longest > 6 ? 13 : 15;
};

export function Key({ items }: { items: { colour: string; children: ReactNode }[] }) {
  return (
    <div className="flex flex-wrap gap-x-5 gap-y-0.5">
      {items.map((k, i) => <span key={i} className="inline-flex items-center gap-2"><span aria-hidden="true" className="size-[13px] flex-none rounded-[4px]" style={{ background: k.colour }} />{k.children}</span>)}
    </div>
  );
}

/** A line through one month, with an optional dashed line for last month. Slide along it, or use the arrow keys, to pick a day. */
export function DayLine({ label, dates, line, compare = [], at, onAt, currency, colour, describe }: {
  label: string; dates: string[]; line: number[]; compare?: number[]; at: number; onAt: (day: number | null) => void; currency: Currency; colour: string; describe: string;
}) {
  const count = Math.max(dates.length, compare.length);
  const hi = roundUp(Math.max(0, ...line, ...compare));
  const lo = -roundUp(-Math.min(0, ...line));
  const top = hi === lo ? 1 : hi;
  const x = (i: number) => i / (count - 1);
  const y = (n: number) => (top - n) / (top - lo);
  // Money changes in steps, so the line does too.
  const path = (list: number[]) => list.map((n, i) => (i ? `H${x(i) * 100}V${y(n) * 100}` : `M0 ${y(n) * 100}`)).join('');
  // A label too close to the zero line would sit on top of it.
  const ticks = (lo ? [hi, 0, lo] : [hi, hi / 2, 0]).filter((n, i, all) => all.indexOf(n) === i && (n === 0 || Math.abs(y(n) - y(0)) > 0.13));
  const gutter = Math.max(...ticks.map((n) => brief(n, currency).length)) * 8 + 10;
  const last = line.length - 1;
  const pick = (e: PointerEvent<HTMLDivElement>) => {
    const box = e.currentTarget.getBoundingClientRect();
    onAt(Math.max(0, Math.min(last, Math.round(((e.clientX - box.left) / box.width) * (count - 1)))));
  };
  const keys = (e: KeyboardEvent) => {
    const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    onAt(Math.max(0, Math.min(last, to)));
  };
  const dot = (n: number, size: number, fill: string) => <span aria-hidden="true" className="absolute -translate-1/2 rounded-full" style={{ left: pct(x(at)), top: pct(y(n)), width: size, height: size, background: fill, boxShadow: '0 0 0 2px var(--color-ground)' }} />;
  const marks = [0, 0.25, 0.5, 0.75, 1].map((p) => Math.round(p * (dates.length - 1)));
  return (
    <div style={{ paddingLeft: gutter }}>
      <div role="slider" tabIndex={0} aria-label={label} aria-valuemin={1} aria-valuemax={last + 1} aria-valuenow={at + 1} aria-valuetext={describe}
        onPointerDown={pick} onPointerMove={pick} onPointerLeave={(e) => e.pointerType === 'mouse' && onAt(null)} onKeyDown={keys}
        className="relative mt-2 h-[150px] cursor-crosshair touch-pan-y rounded-sm outline-offset-8 focus-visible:outline-3 focus-visible:outline-white lg:h-[190px]">
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="absolute inset-0 size-full overflow-visible">
          {ticks.map((n) => <path key={n} d={`M0 ${y(n) * 100}H100`} stroke="#fff" strokeOpacity={n ? 0.2 : 0.5} vectorEffect="non-scaling-stroke" />)}
          <path d={`${path(line)}V${y(0) * 100}H0Z`} fill={colour} fillOpacity=".2" />
          {compare.length > 0 && <path d={path(compare)} stroke="#fff" strokeWidth="2" strokeDasharray="3 5" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
          <path d={path(line)} stroke={colour} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {ticks.map((n) => <span key={n} aria-hidden="true" className="absolute -translate-y-1/2 text-sm whitespace-nowrap text-soft" style={{ left: -gutter, top: pct(y(n)) }}>{brief(n, currency)}</span>)}
        <span aria-hidden="true" className="absolute inset-y-0 w-px bg-white/50" style={{ left: pct(x(at)) }} />
        {compare.length > 0 && dot(compare[Math.min(at, compare.length - 1)], 9, '#fff')}
        {dot(line[at], 13, colour)}
      </div>
      <div aria-hidden="true" className="relative mt-2 h-5 text-[15px] leading-5 text-soft">
        {marks.map((i) => <span key={i} className="absolute -translate-x-1/2" style={{ left: pct(x(i)) }}>{Number(dates[i].slice(8))}</span>)}
      </div>
    </div>
  );
}

/** Money in beside money spent. Tap a month to see its amounts. */
export function InAndSpent({ months, at, onAt, currency, colour }: { months: Month[]; at: number; onAt: (i: number) => void; currency: Currency; colour: string }) {
  const most = Math.max(...months.flatMap((m) => [m.in, m.out]), 1);
  const bar = 'w-[36%] max-w-6 rounded-t-[5px]';
  return (
    <div role="group" aria-label="Month" className="grid grid-cols-6 gap-1">
      {months.map((m, i) => (
        <button key={m.key} type="button" aria-pressed={i === at} aria-label={`${periodName(m.key, 1)}, ${format(m.in, currency)} in, ${format(m.out, currency)} spent`} onClick={() => onAt(i)} className="flex min-w-0 flex-col gap-1.5 rounded-lg">
          <span className={`flex h-[140px] w-full items-end justify-center gap-0.5 border-b border-white/60 lg:h-[190px] ${i === at ? '' : 'opacity-50'}`}>
            <span className={bar} style={{ height: pct(m.in / most), background: colour }} />
            <span className={`${bar} bg-white`} style={{ height: pct(m.out / most) }} />
          </span>
          <span className={`w-full text-center text-[15px] ${i === at ? 'font-bold' : ''}`}>{shortMonth(m.key)}</span>
        </button>
      ))}
    </div>
  );
}

/** The share of money in that was left each month. Months with nothing coming in are skipped. */
export function KeptLine({ months, colour }: { months: Month[]; colour: string }) {
  const kept = months.map(keptShare);
  // One very bad month should not flatten the rest, so the drawing stops at -100 and the label tells the truth.
  const drawn = kept.map((n) => (n === null ? null : Math.max(-100, n)));
  const real = drawn.filter((n) => n !== null);
  const hi = Math.max(50, ...real);
  const lo = Math.min(0, ...real);
  const y = (n: number) => (hi - n) / (hi - lo);
  const x = (i: number) => (i + 0.5) / months.length;
  const path = drawn.map((n, i) => (n === null ? '' : `${i && drawn[i - 1] !== null ? 'L' : 'M'}${x(i) * 100} ${y(n) * 100}`)).join('');
  const dips = (i: number) => (drawn[i - 1] ?? Infinity) > drawn[i]! && (drawn[i + 1] ?? Infinity) > drawn[i]!;
  return (
    <div>
      <div className="relative my-7 h-[110px] lg:my-8 lg:h-[150px]" aria-hidden="true">
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" fill="none" className="absolute inset-0 size-full overflow-visible">
          <path d={`M0 ${y(0) * 100}H100`} stroke="#fff" strokeOpacity=".5" vectorEffect="non-scaling-stroke" />
          <path d={path} stroke={colour} strokeWidth="3" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
        </svg>
        {drawn.map((n, i) => n !== null && (
          <span key={months[i].key}>
            <span className="absolute -translate-1/2 rounded-full" style={{ left: pct(x(i)), top: pct(y(n)), width: i === months.length - 1 ? 14 : 10, height: i === months.length - 1 ? 14 : 10, background: colour, boxShadow: '0 0 0 2px var(--color-ground)' }} />
            <span className={`absolute -translate-x-1/2 text-[15px] font-semibold ${dips(i) ? 'translate-y-[40%]' : '-translate-y-[140%]'}`} style={{ left: pct(x(i)), top: pct(y(n)) }}>{kept[i]! < 0 ? '−' : ''}{Math.abs(kept[i]!)}%</span>
          </span>
        ))}
      </div>
      <div aria-hidden="true" className="grid grid-cols-6 text-center text-[15px] text-soft">{months.map((m) => <span key={m.key}>{shortMonth(m.key)}</span>)}</div>
      <ul className="sr-only">{months.map((m, i) => <li key={m.key}>{shortMonth(m.key)}: {kept[i] === null ? 'nothing came in' : `${kept[i]}% kept`}</li>)}</ul>
    </div>
  );
}

/** From the balance at the start of the month to the one now, one step at a time. */
export function BalanceSteps({ month: b, currency, colour }: { month: BalanceMonth; currency: Currency; colour: string }) {
  const steps: { name: string; from: number; to: number; ends?: boolean }[] = [{ name: 'Start', from: 0, to: b.start, ends: true }];
  let at = b.start;
  const step = (name: string, by: number) => steps.push({ name, from: at, to: (at += by) });
  step('In', b.why.in);
  step('Spent', b.why.spent);
  // Under half a pound or rupee would only show as zero.
  if (Math.abs(b.why.lent) >= 50) step('Lent', b.why.lent);
  if (Math.abs(b.why.moved) >= 50) step('Moved', b.why.moved);
  steps.push({ name: 'Today', from: 0, to: b.now, ends: true });
  const ends = steps.flatMap((s) => [s.from, s.to]);
  const hi = Math.max(0, ...ends);
  const lo = Math.min(0, ...ends);
  const y = (n: number) => (hi === lo ? 1 : (hi - n) / (hi - lo));
  const say = (s: (typeof steps)[number], write: typeof brief) => (s.ends ? write(s.to, currency) : (s.to > s.from ? '+' : '') + write(s.to - s.from, currency));
  const write = steps.some((s) => say(s, brief).length > 9) ? tiny : brief;
  const text = (s: (typeof steps)[number]) => say(s, write);
  const size = labelSize(steps.map(text)) - (steps.length > 5 ? 2 : 0);
  return (
    <>
      <div aria-hidden="true" className="flex gap-1.5 pt-6 lg:gap-3">
        {steps.map((s) => (
          <div key={s.name} className="min-w-0 flex-1 text-center">
            <div className="relative h-[140px] lg:h-[180px]">
              <span className="absolute inset-x-0 border-t border-white/60" style={{ top: pct(y(0)) }} />
              <span className="absolute inset-x-[8%] min-h-[3px] rounded-[5px]" style={{ top: pct(y(Math.max(s.from, s.to))), height: pct(Math.abs(y(s.from) - y(s.to))), background: s.ends ? 'rgb(255 255 255 / 0.42)' : s.to >= s.from ? colour : '#fff' }} />
              <span className="absolute -inset-x-2 -translate-y-full pb-1 font-semibold whitespace-nowrap" style={{ top: pct(y(Math.max(s.from, s.to))), fontSize: size } as CSSProperties}>{text(s)}</span>
            </div>
            <div className="mt-1.5 text-[15px] text-soft">{s.name}</div>
          </div>
        ))}
      </div>
      <ul className="sr-only">{steps.map((s) => <li key={s.name}>{s.name}: {say(s, format)}</li>)}</ul>
    </>
  );
}
