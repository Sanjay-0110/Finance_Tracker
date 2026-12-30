import { Bar, Cell, ComposedChart, LabelList, Line, ResponsiveContainer, XAxis } from 'recharts';
import { format } from '../lib/money';
import { shortMonth } from '../lib/periods';
import type { Split } from '../lib/summary';
import type { Currency } from '../lib/types';

interface Props {
  months: { key: string; split: Split; sum: number }[];
  currency: Currency;
  className: string;
  /** One colour for every bar. Without it, pounds are green and rupees are gold. */
  colour?: string;
  text?: string;
  empty?: string;
}

/** One amount for each month, with the latest month brightest. */
export function MonthBars({ months, currency, className, colour, text = '#DDF1E9', empty = 'Your monthly spending will show here.' }: Props) {
  if (!months.some((m) => m.sum)) return <p className="text-soft">{empty}</p>;
  const label = (n: number) => format(n, currency, { short: true });
  const last = months.length - 1;
  const data = months.map((m) => ({ key: m.key, name: shortMonth(m.key), sum: m.sum, ...m.split }));
  // Six labels share the width of a phone, so longer amounts are set smaller.
  const longest = Math.max(...months.map((m) => label(m.sum).length));
  const size = longest > 8 ? 11 : longest > 6 ? 13 : 15;
  return (
    <>
      <div className={className} aria-hidden="true">
        <ResponsiveContainer width="100%" height="100%" minHeight={200}>
          <ComposedChart data={data} margin={{ top: 26, left: 0, right: 0, bottom: 0 }} barCategoryGap="12%" accessibilityLayer={false}>
            <XAxis dataKey="name" axisLine={false} tickLine={false} interval={0} tick={{ fill: text, fontSize: 16 }} />
            <Bar dataKey="GBP" stackId="s" fill={colour ?? '#3FD3A2'} isAnimationActive={false}>{data.map((m, i) => <Cell key={m.key} fillOpacity={i === last ? 1 : 0.55} radius={(m.INR ? 0 : [8, 8, 0, 0]) as never} />)}</Bar>
            <Bar dataKey="INR" stackId="s" fill={colour ?? '#FFC94D'} radius={[8, 8, 0, 0]} isAnimationActive={false}>
              {data.map((m, i) => <Cell key={m.key} fillOpacity={i === last ? 1 : 0.55} />)}
            </Bar>
            {/* An unseen line through the totals, so every month gets a label whichever currencies it has. */}
            <Line dataKey="sum" stroke="none" dot={false} activeDot={false} isAnimationActive={false}><LabelList dataKey="sum" position="top" fill="#fff" fontSize={size} fontWeight={600} formatter={(v: unknown) => label(Number(v))} /></Line>
          </ComposedChart>
        </ResponsiveContainer>
      </div>
      <ul className="sr-only">{months.map((m) => <li key={m.key}>{shortMonth(m.key)}: {format(m.sum, currency)}</li>)}</ul>
    </>
  );
}
