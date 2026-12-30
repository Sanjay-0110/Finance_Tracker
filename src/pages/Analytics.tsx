import { useLiveQuery } from 'dexie-react-hooks';
import { useLayoutEffect, useMemo, useState, type CSSProperties, type ReactNode } from 'react';
import { db } from '../db';
import { activity, categories, type Activity } from '../lib/analytics';
import { balanceMonth, keptShare, runningSpend, sixMonths, sources, type BalanceMonth, type Month } from '../lib/insights';
import { colourOf, home, looks, type Look } from '../lib/looks';
import { format } from '../lib/money';
import { addMonths, daysOf, periodName, periodOf, shortDate, shortMonth } from '../lib/periods';
import type { Split } from '../lib/summary';
import type { Account, Currency, Entry } from '../lib/types';
import { BalancesDialog, Swatch } from '../ui/Balances';
import { CardFace, cardPaint } from '../ui/Card';
import { BalanceSteps, DayLine, InAndSpent, Key, KeptLine } from '../ui/Charts';
import { useData } from '../ui/data';
import { LookDialog } from '../ui/LookDialog';
import { MonthBars } from '../ui/MonthBars';
import { cardLink, useRoute } from '../ui/route';
import { Panel, signed, SplitBar, useActions, useLabels } from '../ui/shared';

/** Gives the whole app the picked card's colours, and puts emerald and gold back when the page closes. */
function useLook(look: Look) {
  useLayoutEffect(() => {
    const root = document.documentElement;
    const meta = document.querySelector('meta[name="theme-color"]');
    const paint = (l: Look) => {
      const vars = { '--tint': l.tint, '--dark': l.dark, '--band': l.band, '--band-low': l.band, '--light': l.light, '--glow': l.glow, '--color-ground': l.ground, '--color-soft': l.soft, '--color-deep': l.ground };
      for (const [k, v] of Object.entries(vars)) l === home ? root.style.removeProperty(k) : root.style.setProperty(k, v);
      meta?.setAttribute('content', l.ground);
    };
    paint(look);
    return () => paint(home);
  }, [look]);
}

type Tab = 'income' | 'spent' | 'left' | 'balance';
const icons: Record<Tab, string> = { income: 'M17 5L6 16M6 7v9h9', spent: 'M5 17L16 6M7 6h9v9', left: 'M4 8h14M4 14h14', balance: 'M3 7h16v11H3zM3 7l3-3h10l3 3M13 12.5h6' };

export function Analytics() {
  const { entries, accounts, loans, balances, cardLooks, settings, today, categoryName, accountName } = useData();
  const pictures = useLiveQuery(() => db.pictures.toArray(), [], []);
  // The address holds the picked card, so Overview can open one directly.
  const [, picked] = useRoute();
  const setPicked = (id: string | null) => location.replace(cardLink(id));
  const [tab, setTab] = useState<Tab>('spent');
  const [dialog, setDialog] = useState<'look' | 'balances' | null>(null);
  const { rate, monthStart } = settings;
  const now = periodOf(today, monthStart);
  const card = accounts.find((a) => a.id === picked);
  const look = card ? looks[colourOf(card, cardLooks)] : home;
  useLook(look);
  const cur = card?.currency ?? 'GBP';
  const months = useMemo(() => sixMonths(entries, loans, now, monthStart, rate, card), [entries, loans, now, monthStart, rate, card]);
  const went = useMemo(() => categories(entries, now, monthStart, rate, card), [entries, now, monthStart, rate, card]);
  const from = useMemo(() => sources(entries, now, monthStart, rate, card), [entries, now, monthStart, rate, card]);
  const balance = useMemo(() => balanceMonth(card ? [card] : accounts, balances, entries, loans, today, monthStart, rate, cur), [card, accounts, balances, entries, loans, today, monthStart, rate, cur]);
  const each = useMemo(() => new Map(accounts.map((a) => [a.id, { month: sixMonths(entries, loans, now, monthStart, rate, a)[5], balance: balanceMonth([a], balances, entries, loans, today, monthStart, rate, a.currency) }])), [accounts, entries, loans, balances, today, now, monthStart, rate]);
  const list = useMemo(() => activity(entries, loans, card?.id).filter((a) => (tab === 'income' || tab === 'spent' ? a.type === 'entry' && a.entry.kind === (tab === 'income' ? 'income' : 'expense') : true)), [entries, loans, card?.id, tab]);

  const month = periodName(now, monthStart);
  const [before, latest] = months.slice(-2);
  const was = (n: number) => `${monthStart === 1 ? shortMonth(before.key) : 'Last month'} ${format(n, cur, { short: true })}`;
  const boxes: { id: Tab; name: string; amount: string; note: string }[] = [
    { id: 'income', name: 'Income', amount: format(latest.in, cur), note: was(before.in) },
    { id: 'spent', name: 'Expenses', amount: format(latest.out, cur), note: was(before.out) },
    { id: 'left', name: 'Left over', amount: format(latest.left, cur), note: was(before.left) },
    { id: 'balance', name: 'Balance', amount: balance ? format(balance.now, cur) : 'Not set', note: balance ? `Started ${format(balance.start, cur, { short: true })}` : 'Tap to add it' },
  ];
  /** What each card says about itself for the open box. */
  const side = (a: Account) => {
    const { month: m, balance: b } = each.get(a.id)!;
    if (tab === 'balance') return b ? format(b.now, a.currency) : 'Not set';
    return `${format(tab === 'income' ? m.in : tab === 'spent' ? m.out : m.left, a.currency)} ${tab === 'income' ? 'in' : tab}`;
  };
  const colour = look.accent;
  const barColour = card && look.accent;
  const key = !card && <Key items={[{ colour: 'var(--color-pounds)', children: 'Pounds' }, { colour: 'var(--color-rupees)', children: `Rupees, at £1 = ₹${rate}` }]} />;
  // A new card or box starts again from today.
  const view = `${card?.id ?? 'all'}-${tab}`;
  const charts = 'order-3 lg:order-none';
  const accountsPanel = <EachAccount month={month} balanceOf={(id) => each.get(id)!.balance} onPick={setPicked} onSet={() => setDialog('balances')} className={`order-4 lg:order-none ${tab === 'balance' && !card && balance ? '' : 'max-lg:hidden'}`} />;

  return (
    <>
      <h1 className="ml-1.5 text-[27px] leading-tight md:text-[38px]">Analytics</h1>
      {accounts.length > 0 && (
        <div role="group" aria-label="Card shown" className="glass flex gap-1 overflow-x-auto rounded-full p-1 [scrollbar-width:none] lg:hidden">
          {[{ id: null, name: 'All' }, ...accounts].map((a) => (
            <button key={a.id ?? 'all'} type="button" aria-pressed={a.id === (card?.id ?? null)} onClick={() => setPicked(a.id)} className={`min-h-11 max-w-[60%] flex-[1_0_auto] truncate rounded-full px-3.5 font-semibold ${a.id === (card?.id ?? null) ? 'bg-white text-deep' : ''}`}>{a.name.replace(/ account$/i, '')}</button>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-4 md:gap-6 lg:grid lg:grid-cols-[362px_minmax(0,1fr)] lg:items-start lg:gap-7">
        {/* On small screens the two columns come apart, so the panels can follow one order. */}
        <div className="contents lg:flex lg:flex-col lg:gap-5">
          <Cards accounts={accounts} picked={card?.id} onPick={setPicked} picture={(id) => pictures.find((p) => p.id === id)?.src} paint={(a) => cardPaint(looks[colourOf(a, cardLooks)])} side={side} />
          <div className="flex min-h-12 items-center justify-center gap-2.5 max-lg:hidden">
            {card
              ? <><button type="button" className="btn-main" onClick={() => setPicked(null)}>Show all cards</button><button type="button" className="btn" onClick={() => setDialog('look')}>Edit look</button></>
              : <p className="text-soft">Pick a card to see only that card</p>}
          </div>
          {tab === 'income' && (
            <Panel title="Where it came from" className="order-4 lg:order-none">
              {from.length ? from.map((s) => (
                <Share key={s.category} name={categoryName(s.category)} amount={format(s.sum, cur)} share={s.share} split={s.split} most={from[0].sum} colour={barColour}>
                  <p className="text-[15px] text-soft">Into {s.accounts.map(accountName).join(' and ')}</p>
                </Share>
              )) : <p className="text-soft">No money in this month yet.</p>}
            </Panel>
          )}
          {tab === 'spent' && (
            <Panel title="Where it went" className="order-4 gap-3! lg:order-none">
              {went.length ? went.map((c) => <Share key={c.id} name={categoryName(c.id)} amount={format(c.sum, cur)} share={c.share} split={c.split} most={went[0].sum} colour={barColour} />) : <p className="text-soft">Nothing spent this month yet.</p>}
            </Panel>
          )}
          {(tab === 'left' || tab === 'balance') && accounts.length > 0 && accountsPanel}
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-7">
          <section className={`glass relative z-10 order-2 flex flex-col gap-2.5 rounded-[26px] p-3 lg:order-none lg:mt-0 lg:gap-3.5 lg:rounded-[32px] lg:p-[18px] ${card || !accounts.length ? '' : 'max-lg:-mt-4 max-lg:md:-mt-6'}`}>
            <div className="flex items-center justify-between gap-3 px-2">
              <h2 className="min-w-0 text-lg leading-tight font-medium break-words lg:text-[22px]">{card ? `${card.name}, ${month}` : `${month}, all cards`}</h2>
              {card && <button type="button" className="link -my-2.5 flex-none lg:hidden" onClick={() => setDialog('look')}>Edit look</button>}
            </div>
            <div role="group" aria-label="What to look at" className="grid grid-cols-2 gap-2 sm:grid-cols-4 lg:gap-3.5">
              {boxes.map((b) => (
                <button key={b.id} type="button" aria-pressed={b.id === tab} onClick={() => setTab(b.id)} className={`flex min-w-0 flex-col gap-px rounded-[20px] border px-3 py-2.5 text-left lg:px-[18px] lg:py-3.5 ${b.id === tab ? 'border-white bg-white text-ground' : 'border-white/25 bg-white/10'}`}>
                  <span className="flex w-full items-center justify-between gap-2 font-semibold">{b.name}<svg aria-hidden="true" width="20" height="20" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flex-none"><path d={icons[b.id]} /></svg></span>
                  {/* Long amounts shrink to stay on one line inside their box. */}
                  <span className="@container block w-full"><span className="block leading-[1.2] font-semibold tracking-tight whitespace-nowrap" style={{ fontSize: `min(clamp(25px, 2.3vw, 32px), ${(185 / b.amount.length).toFixed(1)}cqw)` }}>{b.amount}</span></span>
                  <span className={`text-[15px] leading-tight ${b.id === tab ? '' : 'text-soft'}`}>{b.note}</span>
                </button>
              ))}
            </div>
          </section>

          {tab === 'income' && (
            <Panel title="Income each month" className={charts}>
              <MonthBars months={months.map((m) => ({ key: m.key, split: m.income, sum: m.in }))} currency={cur} className="h-[210px]" colour={barColour} text={look.soft} empty="Your monthly income will show here." />
              {months.some((m) => m.in) && key}
            </Panel>
          )}
          {tab === 'spent' && (
            <Two>
              <Pace key={view} entries={entries} card={card} now={now} currency={cur} colour={colour} className={charts} />
              <Panel title="Spent each month" className={charts}>
                <MonthBars months={months.map((m) => ({ key: m.key, split: m.spent, sum: m.out }))} currency={cur} className="h-[210px]" colour={barColour} text={look.soft} />
                {months.some((m) => m.out) && key}
              </Panel>
            </Two>
          )}
          {tab === 'left' && (
            <Two>
              <InOut key={view} months={months} currency={cur} colour={colour} className={charts} />
              <Panel title="Share you kept" className={charts}>
                {months.some((m) => m.in) ? <><p className="-mt-3 text-soft">{keptText(latest, cur)}</p><KeptLine months={months} colour={colour} /></> : <p className="text-soft">This shows once money comes in{card ? ' on this card' : ''}.</p>}
              </Panel>
            </Two>
          )}
          {tab === 'balance' && (balance ? (
            <Two>
              <BalanceLine key={view} month={balance} dates={daysOf(now, monthStart)} currency={cur} colour={colour} missing={card ? [] : accounts.filter((a) => !each.get(a.id)!.balance)} className={charts} />
              <Panel title="How the balance changed" className={charts}><BalanceSteps month={balance} currency={cur} colour={colour} /></Panel>
            </Two>
          ) : accounts.length > 0 && (
            <Panel title={card ? 'What is in this account?' : 'What is in your accounts?'} className={charts}>
              <p className="text-soft">Tell the app what is there today. After that, it adds and takes away as you enter things.</p>
              <button type="button" className="btn-main self-start" onClick={() => setDialog('balances')}>Set balances</button>
            </Panel>
          ))}

          <History key={view} title={{ income: 'Every payment in', spent: 'Every spend', left: 'Every entry', balance: 'Every entry' }[tab]} list={list} card={card} />
          {!card && accounts.length > 0 && <p className="order-6 mx-1.5 text-soft lg:hidden">Pick a card to see every entry on it.</p>}
        </div>
      </div>
      {dialog === 'look' && card && <LookDialog account={card} colour={colourOf(card, cardLooks)} picture={pictures.find((p) => p.id === card.id)?.src} onClose={() => setDialog(null)} />}
      {dialog === 'balances' && <BalancesDialog onClose={() => setDialog(null)} />}
    </>
  );
}

const Two = ({ children }: { children: ReactNode }) => <div className="contents lg:grid lg:grid-cols-1 lg:gap-7 xl:grid-cols-2">{children}</div>;

function keptText(m: Month, currency: Currency) {
  const kept = keptShare(m);
  if (kept === null) return 'No money in this month yet';
  const say = (n: number) => format(n * 100, currency, { short: true });
  return kept < 0 ? 'More went out than came in this month' : `${say(kept)} of every ${say(100)} that came in`;
}

function Share({ name, amount, share, split, most, colour, children }: { name: string; amount: string; share: number; split: Split; most: number; colour?: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-medium">{name}</span><span className="whitespace-nowrap"><strong className="font-semibold">{amount}</strong> <span className="text-soft">{share < 0.01 ? 'under 1' : Math.round(share * 100)}%</span></span></div>
      <SplitBar a={split.GBP / most} b={split.INR / most} colour={colour} />
      {children}
    </div>
  );
}

interface Chart { currency: Currency; colour: string; className: string }

/** This month's spending so far, against the same day last month. */
function Pace({ entries, card, now, currency, colour, className }: Chart & { entries: Entry[]; card?: Account; now: string }) {
  const { settings: { rate, monthStart }, today } = useData();
  const [picked, setPicked] = useState<number | null>(null);
  const dates = useMemo(() => daysOf(now, monthStart), [now, monthStart]);
  const past = useMemo(() => daysOf(addMonths(now, -1), monthStart), [now, monthStart]);
  const line = useMemo(() => runningSpend(entries, now, monthStart, rate, card).slice(0, dates.indexOf(today) + 1), [entries, now, monthStart, rate, card, dates, today]);
  const compare = useMemo(() => runningSpend(entries, addMonths(now, -1), monthStart, rate, card), [entries, now, monthStart, rate, card]);
  const at = Math.min(picked ?? line.length - 1, line.length - 1);
  const then = Math.min(at, past.length - 1);
  const had = compare[compare.length - 1] > 0;
  const gap = compare[then] - line[at];
  const day = shortDate(dates[at]);
  const text = !had ? `${format(line[at], currency)} by ${day}` : gap ? `${format(Math.abs(gap), currency)} ${gap > 0 ? 'less' : 'more'} than on ${shortDate(past[then])}` : `The same as on ${shortDate(past[then])}`;
  return (
    <Panel title={monthStart === 1 ? `Spending through ${periodName(now, 1)}` : 'Spending through the month'} className={className}>
      {had || line[line.length - 1] > 0 ? (
        <>
          <p className="-mt-3 text-soft">{text}</p>
          <DayLine label="Day" dates={dates} line={line} compare={had ? compare : []} at={at} onAt={setPicked} currency={currency} colour={colour} describe={`${day}, ${format(line[at], currency)} spent so far. ${text}`} />
          {had && <Key items={[{ colour, children: <span>{day} <strong className="font-semibold">{format(line[at], currency, { short: true })}</strong></span> }, { colour: '#fff', children: <span>{shortDate(past[then])} <strong className="font-semibold">{format(compare[then], currency, { short: true })}</strong></span> }]} />}
        </>
      ) : <p className="text-soft">Your spending will show here, day by day.</p>}
    </Panel>
  );
}

function InOut({ months, currency, colour, className }: Chart & { months: Month[] }) {
  const { settings: { monthStart } } = useData();
  const [at, setAt] = useState(months.length - 1);
  const m = months[at];
  const lent = m.lent ? `, ${m.lent > 0 ? 'after' : 'with'} ${format(Math.abs(m.lent), currency)} ${m.lent > 0 ? 'lent' : 'paid back'}` : '';
  return (
    <Panel title="Money in and spent" className={className}>
      <p aria-live="polite" className="-mt-3 text-soft">{periodName(m.key, monthStart)}, {format(Math.abs(m.left), currency)} {m.left < 0 ? 'more went out than came in' : 'left over'}{lent}</p>
      <InAndSpent months={months} at={at} onAt={setAt} currency={currency} colour={colour} />
      <Key items={[{ colour, children: <span>In <strong className="font-semibold">{format(m.in, currency, { short: true })}</strong></span> }, { colour: '#fff', children: <span>Spent <strong className="font-semibold">{format(m.out, currency, { short: true })}</strong></span> }]} />
    </Panel>
  );
}

function BalanceLine({ month, dates, missing, currency, colour, className }: Chart & { month: BalanceMonth; dates: string[]; missing: Account[] }) {
  const { settings: { monthStart } } = useData();
  const [picked, setPicked] = useState<number | null>(null);
  const at = Math.min(picked ?? month.days.length - 1, month.days.length - 1);
  const text = `${format(month.days[at], currency)} on ${shortDate(dates[at])}`;
  return (
    <Panel title={monthStart === 1 ? `Balance through ${periodName(dates[0].slice(0, 7), 1)}` : 'Balance through the month'} className={className}>
      <p className="-mt-3 text-soft">{text}</p>
      <DayLine label="Day" dates={dates} line={month.days} at={at} onAt={setPicked} currency={currency} colour={colour} describe={text} />
      {month.setOn > dates[0] && <p className="text-[15px] text-soft">Days before {shortDate(month.setOn)} are worked out from your entries.</p>}
      {missing.length > 0 && <p className="text-[15px] text-soft">Not counting {missing.map((a) => a.name).join(' or ')}, because the balance is not set.</p>}
    </Panel>
  );
}

function EachAccount({ month, balanceOf, onPick, onSet, className }: { month: string; balanceOf: (id: string) => BalanceMonth | null; onPick: (id: string) => void; onSet: () => void; className: string }) {
  const { accounts, settings } = useData();
  return (
    <Panel title="In each account" className={`gap-1! ${className}`}>
      <ul>
        {accounts.map((a) => {
          const b = balanceOf(a.id);
          const by = b ? b.now - b.start : 0;
          return (
            <li key={a.id} className="border-t border-white/20">
              <button type="button" onClick={() => onPick(a.id)} className="flex min-h-[58px] w-full items-center gap-3 py-1.5 text-left">
                <Swatch account={a} className="h-[31px] w-[46px]" />
                <span className="min-w-0 flex-1">
                  <span className="flex justify-between gap-2"><span className="min-w-0 truncate font-medium">{a.name}</span>{b ? <strong className="font-semibold whitespace-nowrap">{format(b.now, a.currency)}</strong> : <span className="whitespace-nowrap text-soft">Not set</span>}</span>
                  {b && <span className="block text-[15px] text-soft">{by ? `${by > 0 ? '+' : ''}${format(by, a.currency)}` : 'No change'} {settings.monthStart === 1 ? `in ${month}` : 'this month'}</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button type="button" className="btn mt-2" onClick={onSet}>{accounts.some((a) => balanceOf(a.id)) ? 'Update balances' : 'Set balances'}</button>
    </Panel>
  );
}

function Cards({ accounts, picked, onPick, picture, paint, side }: {
  accounts: Account[]; picked?: string; onPick: (id: string | null) => void; picture: (id: string) => string | undefined; paint: (a: Account) => string; side: (a: Account) => string;
}) {
  if (!accounts.length) return <Panel className="order-1 lg:order-none"><p className="text-soft">Add an account in <a href="#/settings" className="link">Settings</a> to see it here as a card.</p></Panel>;
  // The first account sits at the front of the stack.
  const stack = [...accounts].reverse();
  const n = stack.length;
  const at = accounts.findIndex((a) => a.id === picked);
  const smaller = (behind: number) => Math.max(0.8, 1 - behind * 0.04);
  const heights = { '--near-h': at < 0 ? `${n * 46}px` : '48.93cqw', '--wide-h': `calc(${(n - 1) * 60}px + 59.67cqw)` } as CSSProperties;
  return (
    <section aria-label="Cards" className="order-1 -mx-3.5 overflow-x-clip px-3.5 md:-mx-7 md:px-7 lg:order-none lg:mx-0 lg:overflow-visible lg:px-0">
      <div className="@container mx-auto max-w-[380px]">
        <div className="card-stage relative" style={heights}>
          {stack.map((a, i) => {
            const on = a.id === picked;
            const order = n - 1 - i;
            const front = stack.findIndex((s) => s.id === picked);
            const rank = front < 0 ? i : on ? n - 1 : i > front ? i - 1 : i;
            const move = {
              '--near': at < 0 ? `translateY(${i * 46}px) scale(${smaller(n - 1 - i)})` : `translateX(${(order - at) * 85.1}%) scale(0.82)`,
              '--wide': `translateY(${rank * 60}px) scale(${smaller(n - 1 - rank)})`,
              zIndex: rank, background: paint(a),
            } as CSSProperties;
            return (
              <button key={a.id} type="button" aria-pressed={on} aria-label={`${a.name}, ${side(a)}. ${on ? 'Show all cards' : 'Show only this card'}`} onClick={() => onPick(on ? null : a.id)} className="card-face card-move" style={move}>
                <CardFace account={a} picture={picture(a.id)} side={at < 0 ? side(a) : undefined} />
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

const FIRST = 7;
const STEP = 100;

function History({ title, list, card }: { title: string; list: Activity[]; card?: Account }) {
  const { openForm } = useActions();
  const { accounts, today, accountName } = useData();
  const l = useLabels();
  // Small screens start short, because the list is the last thing on a long page.
  const [start] = useState(() => (matchMedia('(min-width: 1024px)').matches ? STEP : FIRST));
  const [limit, setLimit] = useState(start);
  const day = (date: string) => shortDate(date) + (date.slice(0, 4) === today.slice(0, 4) ? '' : ` ${date.slice(0, 4)}`);
  const rows = list.slice(0, limit).map((a) => {
    const where = (id: string) => (card ? '' : `, ${accountName(id)}`);
    if (a.type === 'loan') return { a, title: a.loan.note || 'Money lent', cat: `Lent to ${a.loan.person}${where(a.loan.accountId)}`, amount: `−${format(a.loan.amount, a.loan.currency)}`, open: () => openForm({ loan: a.loan }) };
    if (a.type === 'payback') return { a, title: a.loan.note || 'Money back', cat: `Paid back by ${a.loan.person}${where(a.payback.accountId)}`, amount: `+${format(a.payback.amount, a.loan.currency)}`, open: () => { location.hash = '#/lent'; } };
    const e = a.entry;
    const title = a.arriving && !e.note ? `From ${accountName(e.accountId)}` : l.title(e);
    const amount = a.arriving ? format(e.toAmount, accounts.find((x) => x.id === e.toAccountId)?.currency ?? 'INR') : signed(e);
    return { a, title, cat: l.category(e) + (card ? '' : `, ${l.account(e)}`), amount, open: () => openForm({ entry: e }) };
  });
  const more = Math.min(STEP, list.length - limit);
  const th = 'border-b border-white/35 py-2.5 font-medium text-soft';
  const td = 'border-b border-white/15 py-1';
  return (
    <Panel title={card ? `${title} on this card` : `${title}, all cards`} className={`order-5 gap-2! lg:order-none ${card ? '' : 'max-lg:hidden'}`}>
      {!list.length && <p className="text-soft">Nothing here yet.</p>}
      {list.length > 0 && (
        <>
          <ul className="lg:hidden">
            {rows.map((r) => (
              <li key={`${r.a.type}${r.a.id}`} className="border-t border-white/20">
                <button type="button" onClick={r.open} className="flex w-full items-center justify-between gap-3 py-2 text-left">
                  <span className="min-w-0"><span className="block truncate font-medium">{r.title}</span><span className="block truncate text-[15px] text-soft">{day(r.a.date)}, {r.cat}</span></span>
                  <strong className="font-semibold whitespace-nowrap">{r.amount}</strong>
                </button>
              </li>
            ))}
          </ul>
          <div className="max-h-[540px] overflow-y-auto pr-3 max-lg:hidden" tabIndex={0} role="region" aria-label="Entries">
            <table className="w-full table-fixed border-separate border-spacing-0 text-left">
              <thead><tr><th scope="col" className={`${th} w-[17%]`}>Date</th><th scope="col" className={`${th} w-[32%]`}>What</th><th scope="col" className={`${th} w-[32%]`}>{card ? 'Category' : 'Category and card'}</th><th scope="col" className={`${th} w-[19%] text-right`}>Amount</th></tr></thead>
              <tbody>{rows.map((r) => (
                <tr key={`${r.a.type}${r.a.id}`}>
                  <td className={`${td} text-soft`}>{day(r.a.date)}</td>
                  <th scope="row" className={`${td} pr-3 font-medium`}><button type="button" onClick={r.open} aria-label={`Open ${r.title}, ${day(r.a.date)}`} className="min-h-10 max-w-full truncate text-left">{r.title}</button></th>
                  <td className={`${td} truncate pr-3 text-soft`}>{r.cat}</td>
                  <td className={`${td} text-right font-semibold`}>{r.amount}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </>
      )}
      <div className="mt-1 flex gap-2 empty:hidden lg:justify-center">
        {more > 0 && <button type="button" className="btn flex-1 lg:flex-none" onClick={() => setLimit(limit + STEP)}>Show {more} more</button>}
        {limit > start && <button type="button" className="btn flex-1 lg:flex-none" onClick={() => setLimit(start)}>Show fewer</button>}
      </div>
    </Panel>
  );
}
