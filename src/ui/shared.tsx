import { createContext, useContext, useEffect, useRef, type ReactNode } from 'react';
import { format } from '../lib/money';
import { shortDate } from '../lib/periods';
import type { Entry, Loan, MoneyFields, Repeat } from '../lib/types';
import { connect, syncNow, useSync } from '../sync/controller';
import { useData } from './data';

export type FormTarget = { entry?: Entry; repeat?: Repeat; asRepeat?: boolean; loan?: Loan; lend?: boolean };
interface Actions {
  openForm: (t?: FormTarget) => void;
  toast: (text: string, undo?: () => void) => void;
}
export const ActionsCtx = createContext<Actions>(null!);
export const useActions = () => useContext(ActionsCtx);

export function Choice<T extends string>({ label, options, value, onChange, className = '' }: {
  label: string; options: { id: T; label: string; name?: string; disabled?: boolean }[]; value: T; onChange: (v: T) => void; className?: string;
}) {
  return (
    <div role="group" aria-label={label} className={`flex gap-0.5 rounded-full bg-[rgb(2_16_12/0.5)] p-1 ${className}`}>
      {options.map((o) => (
        <button key={o.id} type="button" aria-label={o.name} aria-pressed={o.id === value} disabled={o.disabled} onClick={() => onChange(o.id)}
          className={`min-h-11 flex-auto rounded-full px-2.5 font-semibold whitespace-nowrap sm:px-4 ${o.id === value ? 'bg-white text-deep' : 'text-white'}`}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const modeOptions = [{ id: 'both', label: 'Both' }, { id: 'GBP', label: '£ Pounds' }, { id: 'INR', label: '₹ Rupees' }] as const;

export function Panel({ title, children, className = '', id }: { title?: string; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`glass flex min-w-0 flex-col gap-3.5 rounded-[28px] px-[18px] py-5 md:px-7 md:py-6 ${className}`}>
      {title && <h2 className="text-xl">{title}</h2>}
      {children}
    </section>
  );
}

/** Phones reach some pages from Overview instead of the bottom menu. */
export const BackToOverview = () => (
  <a href="#/overview" aria-label="Back to Overview" className="grid size-11 place-items-center md:hidden">
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 4l-7 7 7 7" /></svg>
  </a>
);

export function SplitBar({ a, b, tall, colour }: { a: number; b: number; tall?: boolean; colour?: string }) {
  const pct = (n: number) => `${Math.max(0, Math.min(100, n * 100))}%`;
  return (
    <div aria-hidden="true" className={`flex gap-0.5 overflow-hidden rounded-full bg-white/20 ${tall ? 'h-4' : 'h-[9px]'}`}>
      {a > 0 && <div className="bg-pounds" style={{ width: pct(a), background: colour }} />}
      {b > 0 && <div className="bg-rupees" style={{ width: pct(b), background: colour }} />}
    </div>
  );
}

export function Badge({ item }: { item: MoneyFields }) {
  if (item.kind === 'transfer') return <span aria-hidden="true" className="badge bg-[linear-gradient(120deg,#0C7F5D_50%,#8E6107_50%)]">⇄</span>;
  return <span aria-hidden="true" className={`badge ${item.currency === 'GBP' ? 'bg-pounds-deep' : 'bg-rupees-deep'}`}>{item.currency === 'GBP' ? '£' : '₹'}</span>;
}

export const signed = (e: MoneyFields) => (e.kind === 'income' ? '+' : e.kind === 'expense' ? '−' : '') + format(e.amount, e.currency);

export function useLabels() {
  const { accounts, accountName, categoryName } = useData();
  const received = (e: MoneyFields) => {
    const to = accounts.find((a) => a.id === e.toAccountId)?.currency ?? (e.currency === 'GBP' ? 'INR' : 'GBP');
    return e.kind === 'transfer' ? `${format(e.toAmount, to)} received` : '';
  };
  const category = (e: MoneyFields) => (e.kind === 'transfer' ? 'Transfer' : categoryName(e.category));
  const title = (e: MoneyFields) => e.note || (e.kind === 'transfer' ? `To ${accountName(e.toAccountId)}` : category(e));
  const account = (e: MoneyFields) => (e.kind === 'transfer' ? `${accountName(e.accountId)} to ${accountName(e.toAccountId)}` : accountName(e.accountId));
  return { received, category, title, account };
}

export function EntryRows({ entries }: { entries: Entry[] }) {
  const { openForm } = useActions();
  const l = useLabels();
  return (
    <ul className="flex flex-col">
      {entries.map((e) => (
        <li key={e.id}>
          <button type="button" onClick={() => openForm({ entry: e })} className="flex w-full items-center gap-3 rounded-xl py-1.5 text-left">
            <Badge item={e} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-medium">{l.title(e)}</span>
              <span className="block truncate text-[15px] text-soft">{shortDate(e.date)}, {l.category(e)}{e.repeatId && ', monthly'}</span>
            </span>
            <span className="text-right font-semibold whitespace-nowrap">
              {signed(e)}
              {e.kind === 'transfer' && <span className="block text-[15px] font-normal text-soft">{l.received(e)}</span>}
            </span>
            <span className="sr-only">Edit</span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function Dialog({ label, onClose, children, className = '' }: { label: string; onClose: () => void; children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    if (!d.open) d.showModal();
    // showModal picks the first button, so move to the field that matters.
    d.querySelector<HTMLElement>('[data-first]')?.focus();
    return () => d.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}
      className={`fixed inset-0 m-auto overflow-y-auto ${className}`}>
      {children}
    </dialog>
  );
}

const words = { notSetUp: 'Saved on this device', off: 'Saved on this device', waiting: 'Saving to Google Sheet', syncing: 'Saving to Google Sheet', saved: 'Saved to your Google Sheet', offline: 'Offline, saved on this device', reconnect: 'Reconnect Google', error: 'Sync problem, try again' };

export function SyncStatus({ onlyProblems = false }: { onlyProblems?: boolean }) {
  const { phase } = useSync();
  if (onlyProblems && !['offline', 'reconnect', 'error'].includes(phase)) return null;
  if (phase === 'reconnect' || phase === 'error')
    return <button type="button" className="btn text-base" onClick={() => void (phase === 'error' ? syncNow() : connect())}>{words[phase]}</button>;
  return (
    <p role="status" className="flex items-center gap-2 text-base text-soft">
      {phase === 'saved' && <svg aria-hidden="true" width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M3 9.5l4 4 8-9" /></svg>}
      {words[phase]}
    </p>
  );
}

export function Switch({ label, on, onChange }: { label: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <button type="button" role="switch" aria-checked={on} aria-label={label} onClick={() => onChange(!on)} className="flex h-11 w-16 flex-none items-center rounded-full">
      <span className={`flex h-[34px] w-16 items-center rounded-full border border-white/55 p-1 ${on ? 'justify-end bg-[#0C8561]' : 'justify-start bg-[rgb(2_16_12/0.7)]'}`}><span className="size-6 rounded-full bg-white" /></span>
    </button>
  );
}
