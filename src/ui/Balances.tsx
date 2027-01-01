import { useState, type FormEvent } from 'react';
import { countedId, save } from '../db';
import { balanceOf, balanceText, parseBalance, startFrom } from '../lib/balances';
import { colourOf, looks } from '../lib/looks';
import { convert, format, symbol } from '../lib/money';
import { counted } from '../lib/spendable';
import type { Account, Mode } from '../lib/types';
import { cardPaint } from './Card';
import { useData } from './data';
import { cardLink } from './route';
import { Dialog, Switch, useActions } from './shared';

function useBalances() {
  const { accounts, balances, entries, loans, today } = useData();
  return accounts.map((account) => ({ account, balance: balanceOf(account.id, balances, entries, loans, today) }));
}

export function Swatch({ account, className }: { account: Account; className: string }) {
  const { cardLooks } = useData();
  return <span aria-hidden="true" className={`grid flex-none place-items-center rounded-lg text-lg leading-none font-semibold ${className}`} style={{ background: cardPaint(looks[colourOf(account, cardLooks)]), boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.5), 0 3px 8px rgb(0 0 0 / 0.3)' }}>{symbol(account.currency)}</span>;
}

/** What is in each account now, on Overview. */
export function BalancesPanel({ mode, className = '' }: { mode: Mode; className?: string }) {
  const { settings } = useData();
  const [editing, setEditing] = useState(false);
  const all = useBalances();
  const shown = all.filter((b) => mode === 'both' || b.account.currency === mode);
  if (!shown.length) return null;
  const cur = mode === 'INR' ? 'INR' : 'GBP';
  const sum = shown.reduce((s, b) => s + convert(b.balance ?? 0, b.account.currency, cur, settings.rate), 0);
  const mixed = shown.some((b) => b.balance !== null && b.account.currency !== cur);
  const anySet = shown.some((b) => b.balance !== null);
  const isNew = all.every((b) => b.balance === null);

  return (
    <section aria-label="In your accounts" className={`glass flex min-w-0 flex-col rounded-[26px] px-[18px] pt-4 pb-2 md:rounded-[28px] md:px-7 lg:flex-row lg:flex-wrap lg:items-center lg:gap-x-9 lg:gap-y-4 lg:py-5 ${className}`}>
      {isNew ? (
        <>
          <div className="lg:min-w-0 lg:flex-1">
            <h2 className="text-[19px] lg:text-xl">In your accounts</h2>
            <p className="mt-1 text-soft">Tell the app what is in each account today. After that, it adds and takes away as you enter things.</p>
          </div>
          <div className="mt-3 flex flex-wrap gap-2 lg:mt-0">{shown.map((b) => <Swatch key={b.account.id} account={b.account} className="h-[31px] w-[46px]" />)}</div>
          <button type="button" className="btn-main mt-3 mb-2.5 lg:my-0" onClick={() => setEditing(true)}>Set balances</button>
        </>
      ) : (
        <>
          <div className="pb-2.5 lg:w-[230px] lg:pb-0">
            <div className="flex items-center justify-between gap-3">
              <h2 className="text-[19px] lg:text-xl">In your accounts</h2>
              <button type="button" className="link -my-2.5 lg:hidden" onClick={() => setEditing(true)}>Update</button>
            </div>
            {anySet && (
              <p className="flex flex-wrap items-baseline gap-x-2.5 lg:block">
                <strong className="text-[30px] leading-tight font-semibold tracking-tight lg:block lg:text-[40px]">{format(sum, cur)}</strong>
                {mixed && <span className="text-soft">at £1 = ₹{settings.rate}</span>}
              </p>
            )}
          </div>
          <ul className="lg:grid lg:min-w-0 lg:flex-1 lg:grid-cols-[repeat(auto-fit,minmax(210px,1fr))] lg:gap-3">
            {shown.map(({ account: a, balance }) => (
              <li key={a.id} className="max-lg:border-t max-lg:border-white/20">
                <a href={cardLink(a.id)} className="flex min-h-12 items-center gap-3 no-underline lg:min-h-[76px] lg:gap-3.5 lg:rounded-[22px] lg:border lg:border-white/25 lg:bg-black/25 lg:px-4 lg:py-2.5">
                  <Swatch account={a} className="h-[31px] w-[46px] lg:h-[39px] lg:w-[58px]" />
                  <span className="flex min-w-0 flex-1 items-center justify-between gap-3 lg:block">
                    <span className="min-w-0 truncate font-medium lg:block lg:font-normal lg:text-soft">{a.name}</span>
                    {balance === null
                      ? <span className="whitespace-nowrap text-soft lg:block">Not set</span>
                      : <strong className="text-[19px] font-semibold whitespace-nowrap lg:block lg:text-2xl lg:leading-tight">{format(balance, a.currency)}</strong>}
                  </span>
                  <svg aria-hidden="true" width="16" height="16" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" className="flex-none lg:hidden"><path d="M8 4l7 7-7 7" /></svg>
                </a>
              </li>
            ))}
          </ul>
          <button type="button" className="btn max-lg:hidden" onClick={() => setEditing(true)}>Update balances</button>
        </>
      )}
      {editing && <BalancesDialog onClose={() => setEditing(false)} />}
    </section>
  );
}

export function BalancesDialog({ onClose }: { onClose: () => void }) {
  const { entries, loans, today, settings } = useData();
  const { toast } = useActions();
  const list = useBalances();
  const [typed, setTyped] = useState<Record<string, string>>(() => Object.fromEntries(list.map((b) => [b.account.id, b.balance === null ? '' : balanceText(b.balance)])));
  const [counts, setCounts] = useState<Record<string, boolean>>(() => Object.fromEntries(list.map((b) => [b.account.id, counted(b.account, settings)])));
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const hint = (a: Account, was: number | null) => {
    const text = (typed[a.id] ?? '').trim();
    if (was === null) return text ? '' : 'Leave empty if you do not want a balance here';
    if (!text) return `Leave empty to keep ${format(was, a.currency)}`;
    const n = parseBalance(text);
    if (n === null) return '';
    return n === was ? 'Same as the app has' : `${format(Math.abs(n - was), a.currency)} ${n > was ? 'more' : 'less'} than the app has`;
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const changes: ReturnType<typeof startFrom>[] = [];
    for (const { account: a, balance } of list) {
      const text = (typed[a.id] ?? '').trim();
      if (!text) continue;
      const n = parseBalance(text);
      if (n === null) return setProblem(`Check the amount for ${a.name}. Use numbers, like 1250.50.`);
      if (n !== balance) changes.push(startFrom(a.id, n, entries, loans, today));
    }
    const switched = list.map((b) => b.account).filter((a) => counts[a.id] !== counted(a, settings));
    if (!changes.length && !switched.length && list.every((b) => b.balance === null)) return setProblem('Type the balance of at least one account.');
    setBusy(true);
    try {
      for (const c of changes) await save('balances', c);
      for (const a of switched) await save('settings', { id: countedId(a.id), value: counts[a.id] ? 'yes' : 'no' });
      if (changes.length || switched.length) toast(changes.length ? 'Balances saved' : 'Saved');
      onClose();
    } catch (err) {
      console.error(err);
      setBusy(false);
      setProblem('This could not be saved. Your device may be out of space.');
    }
  };

  return (
    <Dialog label="What is in each account now?" onClose={onClose} className="h-fit max-h-[94dvh] w-full rounded-t-[32px] bg-[linear-gradient(140deg,#0C6A50,#06231B_70%)] max-md:mb-0! md:w-[460px] md:rounded-[32px]">
      <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3.5 px-[18px] pt-4 pb-[max(22px,env(safe-area-inset-bottom))] md:p-6">
        <div className="flex items-center justify-between gap-3">
          <h2 className="text-[23px] leading-tight">What is in each account now?</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 flex-none place-items-center rounded-full border border-white/40 bg-black/25">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 4l14 14M18 4L4 18" /></svg>
          </button>
        </div>
        <p className="text-soft">Copy the balance from your bank app. Entries you add with today's date or later will change it for you.</p>
        {list.map(({ account: a, balance }) => (
          <div key={a.id} className="grid grid-cols-[56px_minmax(0,1fr)] items-center gap-x-3 gap-y-1">
            <label htmlFor={`balance-${a.id}`} className="col-span-2 font-medium break-words">{a.name}, in {a.currency === 'GBP' ? 'pounds' : 'rupees'}</label>
            <Swatch account={a} className="h-[38px] w-14" />
            <input id={`balance-${a.id}`} inputMode="decimal" autoComplete="off" aria-describedby={`hint-${a.id}`} className="field h-[50px] text-[23px] font-semibold" value={typed[a.id] ?? ''}
              onChange={(e) => { setTyped({ ...typed, [a.id]: e.target.value.replace(/[^\d.,−-]/g, '').slice(0, 16) }); setProblem(''); }} />
            <p id={`hint-${a.id}`} aria-live="polite" className="col-start-2 text-[15px] text-soft empty:hidden">{hint(a, balance)}</p>
            <div className="col-start-2 flex items-center justify-between gap-3">
              <span aria-hidden="true">Count in Left to spend</span>
              <Switch label={`Count ${a.name} in Left to spend`} on={counts[a.id]} onChange={(on) => { setCounts({ ...counts, [a.id]: on }); setProblem(''); }} />
            </div>
          </div>
        ))}
        <p className="text-[15px] text-soft">Changing a balance does not count as spending or money in.</p>
        {problem && <p role="alert" className="font-medium text-alert">{problem}</p>}
        <button type="submit" disabled={busy} className="btn-main min-h-[54px] text-[19px]">Save balances</button>
      </form>
    </Dialog>
  );
}
