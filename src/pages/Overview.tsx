import { useState } from 'react';
import { Bar, Cell, ComposedChart, LabelList, Line, ResponsiveContainer, XAxis } from 'recharts';
import { byPerson, formatSplit, initials, lentInPeriod, sumLoans } from '../lib/loans';
import { format } from '../lib/money';
import { addMonths, periodEnd, periodName, periodOf, shortDate, shortMonth } from '../lib/periods';
import { budgetLines, shownIn, total, totals, view } from '../lib/summary';
import type { Mode } from '../lib/types';
import { useData } from '../ui/data';
import { Choice, EntryRows, modeOptions, Panel, SplitBar, SyncStatus, useActions } from '../ui/shared';

export function Overview() {
  const { entries, budgets, loans, settings, today, categoryName } = useData();
  const { openForm } = useActions();
  const [mode, setMode] = useState<Mode>('both');
  const { rate, monthStart } = settings;
  const cur = shownIn(mode);
  const now = periodOf(today, monthStart);
  const t = totals(entries, now, monthStart);
  const spent = view(t.spent, mode, rate);
  const income = total(view(t.income, mode, rate));
  // Money lent has left your account, so it lowers what is left until it comes back.
  const lent = lentInPeriod(loans, now, monthStart);
  const lentShown = total(view(lent, mode, rate));
  const left = income - total(spent) - lentShown;
  const people = byPerson(loans);
  const owing = loans.filter((l) => l.left > 0);
  const base = Math.max(income, total(spent), 1);
  const lines = budgetLines(t.byCategory, budgets, mode, rate).sort((a, b) => total(b.spent) - total(a.spent));
  const over = lines.filter((l) => l.over).map((l) => categoryName(l.category));
  const months = Array.from({ length: 6 }, (_, i) => {
    const key = addMonths(now, i - 5);
    const s = view(totals(entries, key, monthStart).spent, mode, rate);
    return { key, name: shortMonth(key), GBP: s.GBP, INR: s.INR, sum: total(s) };
  });
  const latest = entries.filter((e) => mode === 'both' || e.currency === mode || e.kind === 'transfer').slice(0, 6);
  const title = monthStart === 1 ? `Left to spend in ${periodName(now, 1)}` : `Left to spend until ${shortDate(periodEnd(now, monthStart))}`;
  const strip = 'absolute w-[46%] rounded-[24px] px-4 py-3 h-[190px] text-base font-medium md:flex md:justify-between md:gap-3 md:px-6 md:text-xl transition-opacity';
  const edge = { boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.5)' };

  return (
    <>
      <div className="md:hidden"><SyncStatus onlyProblems /></div>
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr] lg:gap-7">
        <section className="relative min-w-0 pt-[70px] md:pt-[78px]">
          <div className={`${strip} top-2 left-[2%] -rotate-2 bg-[linear-gradient(140deg,#0C8561,#075440)] ${mode === 'INR' ? 'opacity-30' : ''}`} style={edge}>
            <span>Pounds</span><strong className="block text-xl leading-tight font-semibold">{format(t.left.GBP - lent.GBP, 'GBP')}</strong>
          </div>
          <div className={`${strip} top-1 right-[2%] rotate-[1.6deg] bg-[linear-gradient(140deg,#9A6A08,#634203)] ${mode === 'GBP' ? 'opacity-30' : ''}`} style={edge}>
            <span>Rupees</span><strong className="block text-xl leading-tight font-semibold">{format(t.left.INR - lent.INR, 'INR')}</strong>
          </div>
          <div className="glass relative flex flex-col gap-4 rounded-[28px] p-5 md:gap-5 md:p-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-lg font-medium md:text-[22px]">{title}</h1>
              <Choice label="Currency shown" className="w-full sm:w-auto" value={mode} onChange={setMode} options={[...modeOptions]} />
            </div>
            <div className="flex flex-wrap items-baseline gap-x-5">
              <p className="text-[clamp(44px,14vw,64px)] leading-none font-semibold tracking-tight md:text-[clamp(60px,7vw,104px)]">{format(left, cur)}</p>
              {mode === 'both' && <p className="text-soft">at £1 = ₹{rate}</p>}
            </div>
            <SplitBar tall a={spent.GBP / base} b={spent.INR / base} />
            <div className="flex flex-wrap justify-between gap-x-6">
              <p><strong className="font-semibold">{format(total(spent), cur)}</strong> spent</p>
              <p><strong className="font-semibold">{format(income, cur)}</strong> money in</p>
            </div>
            {lentShown !== 0 && <p className="-mt-2 text-soft">{format(Math.abs(lentShown), cur)} {lentShown > 0 ? 'lent out this month' : 'more came back than you lent this month'}</p>}
          </div>
        </section>

        {people.length > 0 && (
          <a href="#/lent" className="glass flex items-center gap-3 rounded-[26px] px-[18px] py-3 no-underline md:hidden">
            <span aria-hidden="true" className="avatar">{initials(people[0].name)}</span>
            <span className="min-w-0 flex-1">
              <span className="block font-semibold">Owed to you</span>
              <span className="block text-[15px] text-soft">{owing.length ? `${byPerson(owing).length} ${byPerson(owing).length === 1 ? 'person' : 'people'}, ${owing.length} ${owing.length === 1 ? 'loan' : 'loans'}` : 'All paid back'}</span>
            </span>
            <strong className="text-right text-xl font-semibold">{formatSplit(sumLoans(loans).left)}</strong>
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M8 4l7 7-7 7" /></svg>
          </a>
        )}

        <Panel title="Spent each month" className="order-last lg:order-none">
          {months.some((m) => m.sum) ? (
            <div className="h-[270px] lg:h-auto lg:min-h-[270px] lg:flex-1" aria-hidden="true">
              <ResponsiveContainer width="100%" height="100%" minHeight={250}>
                <ComposedChart data={months} margin={{ top: 26, left: 0, right: 0, bottom: 0 }} barCategoryGap="12%" accessibilityLayer={false}>
                  <XAxis dataKey="name" axisLine={false} tickLine={false} interval={0} tick={{ fill: '#DDF1E9', fontSize: 16 }} />
                  <Bar dataKey="GBP" stackId="s" fill="#3FD3A2" isAnimationActive={false}>{months.map((m, i) => <Cell key={m.key} fillOpacity={i === 5 ? 1 : 0.55} radius={(m.INR ? 0 : [8, 8, 0, 0]) as never} />)}</Bar>
                  <Bar dataKey="INR" stackId="s" fill="#FFC94D" radius={[8, 8, 0, 0]} isAnimationActive={false}>
                    {months.map((m, i) => <Cell key={m.key} fillOpacity={i === 5 ? 1 : 0.55} />)}
                  </Bar>
                  {/* An unseen line through the totals, so every month gets a label whichever currencies it has. */}
                  <Line dataKey="sum" stroke="none" dot={false} activeDot={false} isAnimationActive={false}><LabelList dataKey="sum" position="top" fill="#fff" fontSize={15} fontWeight={600} formatter={(v: unknown) => format(Number(v), cur, { short: true })} /></Line>
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          ) : <p className="text-soft">Your monthly spending will show here.</p>}
          <ul className="sr-only">{months.map((m) => <li key={m.key}>{m.name}: {format(m.sum, cur)}</li>)}</ul>
        </Panel>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-7">
        <Panel title="Budgets" className="max-md:hidden">
          {lines.length ? lines.map((l) => (
            <div key={l.category} className="flex flex-col gap-1.5">
              <div className="flex justify-between gap-4">
                <span className="font-medium">{categoryName(l.category)} {l.over && <span className="font-semibold text-alert">over budget</span>}</span>
                <span className="whitespace-nowrap text-soft"><strong className="font-semibold text-white">{format(total(l.spent), cur)}</strong> of {format(l.limit, cur)}</span>
              </div>
              <SplitBar a={l.spent.GBP / Math.max(l.limit, total(l.spent), 1)} b={l.spent.INR / Math.max(l.limit, total(l.spent), 1)} />
            </div>
          )) : <p className="text-soft">No limits yet. <a href="#/budgets" className="link">Set your first budget</a></p>}
        </Panel>
        <Panel title="Latest entries" className="gap-2!">
          {over.length > 0 && <p className="font-medium text-alert md:hidden">{over.length === 1 ? `${over[0]} is over budget` : `${over.length} budgets are over`}</p>}
          {latest.length ? <EntryRows entries={latest} /> : (
            <div className="flex flex-col items-start gap-3">
              <p className="text-soft">Nothing here yet. Add what you spent or earned today.</p>
              <button type="button" className="btn" onClick={() => openForm()}>Add your first entry</button>
            </div>
          )}
        </Panel>
      </div>
    </>
  );
}
