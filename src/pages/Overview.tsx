import { useState, type ReactNode } from 'react';
import { byPerson, formatSplit, initials, lentInPeriod, sumLoans } from '../lib/loans';
import { format } from '../lib/money';
import { addMonths, daysOf, periodEnd, periodName, periodOf, shortDate } from '../lib/periods';
import { counted, spendable } from '../lib/spendable';
import { budgetLines, shownIn, total, totals, view } from '../lib/summary';
import type { Currency, Mode } from '../lib/types';
import { BalancesPanel } from '../ui/Balances';
import { useData } from '../ui/data';
import { settingsIcon } from '../ui/icons';
import { MonthBars } from '../ui/MonthBars';
import { Choice, EntryRows, modeOptions, Panel, SplitBar, SyncStatus, useActions } from '../ui/shared';

const change = (n: number, c: Currency) => (n > 0 ? '+' : '') + format(n, c);
const list = (names: string[]) => new Intl.ListFormat('en-GB').format(names);

function Figure({ name, children }: { name: string; children: ReactNode }) {
  return <div><dt className="text-soft">{name}</dt><dd className="text-xl font-semibold whitespace-nowrap">{children}</dd></div>;
}

export function Overview() {
  const { entries, accounts, balances, budgets, loans, settings, today, categoryName } = useData();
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
  // With balances set, what is left is the real money in your accounts, so it carries over between months.
  const from = (m: Mode) => spendable(accounts, balances, entries, loans, today, settings, m);
  const own = from(mode);
  const anyOwn = from('both') !== null;
  const left = own ? own.now : income - total(spent) - lentShown;
  const people = byPerson(loans);
  const owing = loans.filter((l) => l.left > 0);
  const bar = own ? own.spent : spent;
  const base = Math.max(own ? own.start + own.in : income, total(bar), 1);
  const mine = accounts.filter((a) => mode === 'both' || a.currency === mode);
  const unset = mine.filter((a) => counted(a, settings) && !balances.some((b) => b.id === a.id)).map((a) => a.name);
  const leftOut = mine.filter((a) => !counted(a, settings)).map((a) => a.name);
  const strips = (c: Currency) => {
    const s = from(c);
    if (s) return format(s.now, c);
    if (!anyOwn) return format(t.left[c] - lent[c], c);
    return accounts.some((a) => a.currency === c && counted(a, settings)) ? 'Not set' : 'Not counted';
  };
  const lines = budgetLines(t.byCategory, budgets, mode, rate).sort((a, b) => total(b.spent) - total(a.spent));
  const over = lines.filter((l) => l.over).map((l) => categoryName(l.category));
  const months = Array.from({ length: 6 }, (_, i) => {
    const key = addMonths(now, i - 5);
    const s = view(totals(entries, key, monthStart).spent, mode, rate);
    return { key, split: s, sum: total(s) };
  });
  const latest = entries.filter((e) => mode === 'both' || e.currency === mode || e.kind === 'transfer').slice(0, 6);
  const title = monthStart === 1 ? `Left to spend in ${periodName(now, 1)}` : `Left to spend until ${shortDate(periodEnd(now, monthStart))}`;
  const strip = 'absolute w-[46%] rounded-[24px] px-4 py-3 h-[190px] text-base font-medium md:flex md:justify-between md:gap-3 md:px-6 md:text-xl transition-opacity';
  const edge = { boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.5)' };

  return (
    <>
      <div className="flex items-center justify-between gap-3 md:hidden">
        <p className="ml-1.5 text-[21px] font-bold">Finance tracker</p>
        <a href="#/settings" aria-label="Settings" className="glass grid size-12 flex-none place-items-center rounded-full">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{settingsIcon}</svg>
        </a>
      </div>
      <div className="empty:hidden md:hidden"><SyncStatus onlyProblems /></div>
      <div className="grid gap-5 lg:grid-cols-[3fr_2fr] lg:gap-7">
        <section className="relative min-w-0 pt-[70px] md:pt-[78px]">
          <div className={`${strip} top-2 left-[2%] -rotate-2 bg-[linear-gradient(140deg,#0C8561,#075440)] ${mode === 'INR' ? 'opacity-30' : ''}`} style={edge}>
            <span>Pounds</span><strong className="block text-xl leading-tight font-semibold">{strips('GBP')}</strong>
          </div>
          <div className={`${strip} top-1 right-[2%] rotate-[1.6deg] bg-[linear-gradient(140deg,#9A6A08,#634203)] ${mode === 'GBP' ? 'opacity-30' : ''}`} style={edge}>
            <span>Rupees</span><strong className="block text-xl leading-tight font-semibold">{strips('INR')}</strong>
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
            <SplitBar tall a={bar.GBP / base} b={bar.INR / base} />
            {own ? (
              <>
                <dl className="flex flex-wrap gap-x-7 gap-y-3 md:gap-x-10">
                  <Figure name={`You had on ${shortDate(daysOf(now, monthStart)[0])}`}>{format(own.start, cur)}</Figure>
                  <Figure name="Money in">{change(own.in, cur)}</Figure>
                  <Figure name="Spent">{change(0 - total(own.spent), cur)}</Figure>
                  {own.lent !== 0 && <Figure name={own.lent < 0 ? 'Lent' : 'Paid back to you'}>{change(own.lent, cur)}</Figure>}
                  {own.moved !== 0 && <Figure name={own.moved < 0 ? 'Moved out' : 'Moved in'}>{change(own.moved, cur)}</Figure>}
                </dl>
                {(leftOut.length > 0 || unset.length > 0 || own.elsewhere > 0) && (
                  <p className="-mt-1 text-soft">
                    {[leftOut.length > 0 && `Not counting ${list(leftOut)}.`, unset.length > 0 && `No balance set for ${list(unset)}.`, own.elsewhere > 0 && `${format(own.elsewhere, cur)} more was spent from accounts not counted here.`].filter(Boolean).join(' ')}
                  </p>
                )}
              </>
            ) : (
              <>
                <div className="flex flex-wrap justify-between gap-x-6">
                  <p><strong className="font-semibold">{format(total(spent), cur)}</strong> spent</p>
                  <p><strong className="font-semibold">{format(income, cur)}</strong> money in</p>
                </div>
                {lentShown !== 0 && <p className="-mt-2 text-soft">{format(Math.abs(lentShown), cur)} {lentShown > 0 ? 'lent out this month' : 'more came back than you lent this month'}</p>}
                {unset.length > 0 && <p className="-mt-2 text-soft">Set your balances below to carry money over from last month.</p>}
              </>
            )}
          </div>
        </section>

        <BalancesPanel mode={mode} className="lg:order-last lg:col-span-2" />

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
          <MonthBars months={months} currency={cur} className="h-[270px] lg:h-auto lg:min-h-[270px] lg:flex-1" />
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
