import { useLiveQuery } from 'dexie-react-hooks';
import { useLayoutEffect, useMemo, useState, type CSSProperties } from 'react';
import { db } from '../db';
import { activity, figures, type Activity } from '../lib/analytics';
import { colourOf, home, looks, type Look } from '../lib/looks';
import { format } from '../lib/money';
import { addMonths, periodName, periodOf, shortDate } from '../lib/periods';
import type { Account } from '../lib/types';
import { CardFace, cardPaint } from '../ui/Card';
import { useData } from '../ui/data';
import { LookDialog } from '../ui/LookDialog';
import { MonthBars } from '../ui/MonthBars';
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

export function Analytics() {
  const { entries, accounts, loans, cardLooks, settings, today, categoryName } = useData();
  const pictures = useLiveQuery(() => db.pictures.toArray(), [], []);
  const [picked, setPicked] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const { rate, monthStart } = settings;
  const now = periodOf(today, monthStart);
  const card = accounts.find((a) => a.id === picked);
  const look = card ? looks[colourOf(card, cardLooks)] : home;
  useLook(look);
  const cur = card?.currency ?? 'GBP';
  const f = useMemo(() => figures(entries, now, monthStart, rate, card), [entries, now, monthStart, rate, card]);
  const spentOn = useMemo(() => new Map(accounts.map((a) => [a.id, figures(entries, now, monthStart, rate, a).spent])), [accounts, entries, now, monthStart, rate]);
  const list = useMemo(() => activity(entries, loans, card?.id), [entries, loans, card?.id]);

  const month = periodName(now, monthStart);
  const when = monthStart === 1 ? `in ${month}` : month;
  const last = monthStart === 1 ? periodName(addMonths(now, -1), 1) : 'last month';
  const change = !f.before ? (f.spent ? `Nothing spent in ${last}` : '') : f.saved ? `${format(Math.abs(f.saved), cur)} ${f.saved > 0 ? 'less' : 'more'} than ${last}` : `The same as ${last}`;
  const both = !card && f.spentIn.INR > 0;
  const most = f.categories[0]?.sum ?? 1;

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
          <Cards accounts={accounts} picked={card?.id} onPick={setPicked} picture={(id) => pictures.find((p) => p.id === id)?.src} paint={(a) => cardPaint(looks[colourOf(a, cardLooks)])} spent={(a) => format(spentOn.get(a.id) ?? 0, a.currency)} />
          <div className="flex min-h-12 items-center justify-center gap-2.5 max-lg:hidden">
            {card
              ? <><button type="button" className="btn-main" onClick={() => setPicked(null)}>Show all cards</button><button type="button" className="btn" onClick={() => setEditing(true)}>Edit look</button></>
              : <p className="text-soft">Pick a card to see only that card</p>}
          </div>
          <Panel title="Where it went" className="order-4 gap-3! lg:order-none">
            {f.categories.length ? f.categories.map((c) => (
              <div key={c.id} className="flex flex-col gap-1.5">
                <div className="flex justify-between gap-3"><span className="min-w-0 truncate font-medium">{categoryName(c.id)}</span><span className="whitespace-nowrap"><strong className="font-semibold">{format(c.sum, cur)}</strong> <span className="text-soft">{c.share < 0.01 ? 'under 1' : Math.round(c.share * 100)}%</span></span></div>
                <SplitBar a={c.split.GBP / most} b={c.split.INR / most} colour={card && look.accent} />
              </div>
            )) : <p className="text-soft">Nothing spent this month yet.</p>}
          </Panel>
        </div>

        <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-7">
          <div className="contents lg:grid lg:grid-cols-2 lg:gap-7">
            <section className={`glass relative z-10 order-2 flex min-h-[190px] flex-col justify-center gap-2.5 rounded-[26px] px-5 py-4 lg:order-none lg:mt-0 lg:gap-4 lg:px-7 ${card ? '' : 'max-lg:-mt-4 max-lg:md:-mt-6'}`}>
              <div className="flex items-center justify-between gap-3">
                <h2 className="min-w-0 text-lg font-medium lg:text-[22px]">{card ? <><span className="lg:hidden">Spent {when}</span><span className="max-lg:hidden">{card.name}, spent {when}</span></> : `Spent ${when}`}</h2>
                {card && <button type="button" className="link -my-2.5 flex-none lg:hidden" onClick={() => setEditing(true)}>Edit look</button>}
              </div>
              <p className="text-[clamp(40px,12.5vw,50px)] leading-none font-semibold tracking-tight lg:text-[clamp(48px,5vw,76px)]">{format(f.spent, cur)}</p>
              {change && <p className="font-medium">{change}</p>}
              <p className="text-soft">{both ? `${format(f.spentIn.GBP, 'GBP')} and ${format(f.spentIn.INR, 'INR')}, at £1 = ₹${rate}` : `${format(f.income, cur)} money in`}</p>
            </section>
            <Panel title="Spent each month" className="order-3 lg:order-none">
              <MonthBars months={f.months} currency={cur} className="h-[210px]" colour={card && look.accent} text={look.soft} />
            </Panel>
          </div>
          <History key={card?.id ?? 'all'} list={list} card={card} />
          {!card && accounts.length > 0 && <p className="order-6 mx-1.5 text-soft lg:hidden">Pick a card to see every entry on it.</p>}
        </div>
      </div>
      {editing && card && <LookDialog account={card} colour={colourOf(card, cardLooks)} picture={pictures.find((p) => p.id === card.id)?.src} onClose={() => setEditing(false)} />}
    </>
  );
}

function Cards({ accounts, picked, onPick, picture, paint, spent }: {
  accounts: Account[]; picked?: string; onPick: (id: string | null) => void; picture: (id: string) => string | undefined; paint: (a: Account) => string; spent: (a: Account) => string;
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
              <button key={a.id} type="button" aria-pressed={on} aria-label={`${a.name}, ${spent(a)} spent. ${on ? 'Show all cards' : 'Show only this card'}`} onClick={() => onPick(on ? null : a.id)} className="card-face card-move" style={move}>
                <CardFace account={a} picture={picture(a.id)} side={at < 0 ? `${spent(a)} spent` : undefined} />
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

function History({ list, card }: { list: Activity[]; card?: Account }) {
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
    <Panel title={card ? 'Every entry on this card' : 'Every entry, all cards'} className={`order-5 gap-2! lg:order-none ${card ? '' : 'max-lg:hidden'}`}>
      {!list.length && <p className="text-soft">{card ? 'Nothing on this card yet.' : 'Nothing here yet.'} Add what you spent or earned today.</p>}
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
