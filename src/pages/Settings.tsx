import { useRef, useState, type FormEvent, type ReactNode } from 'react';
import { db, newId, save, setDeleted } from '../db';
import { planImport, toCsv, type ImportPlan } from '../lib/csv';
import type { Account, Category, Currency } from '../lib/types';
import { connect, disconnect, syncNow, useSync } from '../sync/controller';
import { useData } from '../ui/data';
import { Choice, Dialog, Panel, signed, SyncStatus, useActions, useLabels } from '../ui/shared';

const ordinal = (n: number) => `${n}${n % 10 === 1 && n !== 11 ? 'st' : n % 10 === 2 && n !== 12 ? 'nd' : n % 10 === 3 && n !== 13 ? 'rd' : 'th'}`;

function Row({ title, detail, children }: { title: string; detail: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-12 items-center justify-between gap-3.5">
      <div className="min-w-0"><div className="font-medium break-words">{title}</div><div className="text-base text-soft">{detail}</div></div>
      {children}
    </div>
  );
}

export function Settings() {
  const { accounts, repeats, settings, categories } = useData();
  const { openForm } = useActions();
  const l = useLabels();
  const [account, setAccount] = useState<Account | 'new' | null>(null);
  const [editCats, setEditCats] = useState(false);
  const put = (id: string, value: string) => void save('settings', { id, value });
  const chips = (kind: 'expense' | 'income') => (
    <ul className="flex flex-wrap gap-2">{categories.filter((c) => c.kind === kind).map((c) => <li key={c.id} className="rounded-full bg-white/15 px-3.5 py-1.5 font-medium">{c.name}</li>)}</ul>
  );

  return (
    <>
      <h1 className="ml-1.5 text-[27px] leading-tight md:text-[38px]">Settings</h1>
      <div className="grid items-start gap-5 lg:grid-cols-2 lg:gap-6">
        <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
          <Panel title="Accounts and debit cards">
            {accounts.map((a) => (
              <div key={a.id} className="flex min-h-12 items-center gap-3.5">
                <span aria-hidden="true" className={`badge ${a.currency === 'GBP' ? 'bg-pounds-deep' : 'bg-rupees-deep'}`}>{a.currency === 'GBP' ? '£' : '₹'}</span>
                <div className="min-w-0 flex-1"><div className="truncate font-medium">{a.name}</div><div className="text-base text-soft">{a.currency === 'GBP' ? 'Pounds' : 'Rupees'}{a.debitCard && ', debit card linked'}</div></div>
                <button type="button" className="link" aria-label={`Edit ${a.name}`} onClick={() => setAccount(a)}>Edit</button>
              </div>
            ))}
            <p className="text-base text-soft">Use nicknames only. Never enter card or account numbers.</p>
            <button type="button" className="btn self-start" onClick={() => setAccount('new')}>Add account</button>
          </Panel>
          <Panel title="Repeats every month">
            {!repeats.length && <p className="text-soft">Rent, salary and subscriptions can be added for you each month.</p>}
            {repeats.map((r) => (
              <Row key={r.id} title={l.title(r)} detail={`On the ${ordinal(r.day)}, ${l.account(r)}`}>
                <div className="flex flex-none items-center gap-3"><strong className="font-semibold">{signed(r)}</strong><button type="button" className="link" aria-label={`Edit ${l.title(r)} repeat`} onClick={() => openForm({ repeat: r })}>Edit</button></div>
              </Row>
            ))}
            <button type="button" className="btn self-start" onClick={() => openForm({ asRepeat: true })}>Add repeating entry</button>
          </Panel>
        </div>
        <div className="flex min-w-0 flex-col gap-5 lg:gap-6">
          <Panel title="Money and month">
            <Row title="Money sent home" detail={settings.transfers ? 'Transfer shows when you add an entry' : 'Transfer is hidden'}>
              <button type="button" role="switch" aria-checked={settings.transfers} aria-label="Money sent home" onClick={() => put('transfers', settings.transfers ? 'off' : 'on')} className="flex h-11 w-16 flex-none items-center rounded-full">
                <span className={`flex h-[34px] w-16 items-center rounded-full border border-white/55 p-1 ${settings.transfers ? 'justify-end bg-[#0C8561]' : 'justify-start bg-[rgb(2_16_12/0.7)]'}`}><span className="size-6 rounded-full bg-white" /></span>
              </button>
            </Row>
            <Row title="Exchange rate" detail="You set this. Used for combined totals and transfers"><RateInput key={settings.rate} rate={settings.rate} onSave={(r) => put('rate', String(r))} /></Row>
            <Row title="Month starts on" detail="Set this to your payday if you prefer">
              <select aria-label="Day the month starts" className="field flex-none" value={settings.monthStart} onChange={(e) => put('monthStart', e.target.value)}>
                {Array.from({ length: 28 }, (_, i) => <option key={i} value={i + 1}>{ordinal(i + 1)}</option>)}
              </select>
            </Row>
          </Panel>
          <Panel title="Categories">
            <h3 className="text-soft">Expenses</h3>{chips('expense')}
            <h3 className="text-soft">Income</h3>{chips('income')}
            <button type="button" className="btn self-start" onClick={() => setEditCats(true)}>Edit categories</button>
          </Panel>
          <DataPanel />
        </div>
      </div>
      {account && <AccountDialog account={account === 'new' ? null : account} onClose={() => setAccount(null)} />}
      {editCats && <CategoriesDialog onClose={() => setEditCats(false)} />}
    </>
  );
}

function RateInput({ rate, onSave }: { rate: number; onSave: (r: number) => void }) {
  const [text, setText] = useState(String(rate));
  const commit = () => {
    const n = Number(text);
    if (n > 0 && Number.isFinite(n)) n !== rate && onSave(n);
    else setText(String(rate));
  };
  return (
    <label className="flex flex-none items-center gap-2 whitespace-nowrap">£1 = ₹
      <input inputMode="decimal" aria-label="Rupees for one pound" className="field w-[88px]" value={text} onChange={(e) => /^\d{0,5}(\.\d{0,4})?$/.test(e.target.value) && setText(e.target.value)} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  );
}

function DataPanel() {
  const { entries, accounts, categories } = useData();
  const { toast } = useActions();
  const sync = useSync();
  const file = useRef<HTMLInputElement>(null);
  const [plan, setPlan] = useState<ImportPlan | null>(null);
  const on = !['notSetUp', 'off'].includes(sync.phase);

  const download = async () => {
    const [acc, cat] = await Promise.all([db.accounts.toArray(), db.categories.toArray()]);
    const url = URL.createObjectURL(new Blob([toCsv(entries, acc, cat)], { type: 'text/csv' }));
    const a = Object.assign(document.createElement('a'), { href: url, download: `finance-tracker-${new Date().toISOString().slice(0, 10)}.csv` });
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };
  const choose = async (f?: File) => {
    if (!f) return;
    const known = new Set(await db.entries.toCollection().primaryKeys());
    setPlan(planImport(await f.text(), known, accounts, categories, newId));
    file.current!.value = '';
  };
  const apply = async (p: ImportPlan) => {
    await db.transaction('rw', db.entries, db.accounts, db.categories, async () => {
      for (const a of p.accounts) await save('accounts', a);
      for (const c of p.categories) await save('categories', c);
      for (const e of p.entries) await save('entries', e);
    });
    setPlan(null);
    toast(`${p.entries.length} ${p.entries.length === 1 ? 'entry' : 'entries'} imported`);
  };

  return (
    <Panel title="Your data">
      <Row title="Google Drive" detail={sync.phase === 'notSetUp' ? 'Not set up yet. Follow docs/google-setup.md in the project.' : on ? 'Connected to your own Google Sheet' : 'Connect to use the app on your phone and laptop'}>
        {on && <button type="button" className="link" onClick={() => disconnect()}>Disconnect</button>}
      </Row>
      {sync.message && <p role="alert" className="text-alert">{sync.message}</p>}
      {on && <SyncStatus />}
      <div className="flex flex-wrap gap-2.5">
        {sync.phase === 'off' && <button type="button" className="btn-main" onClick={() => void connect()}>Connect Google Drive</button>}
        {on && sync.phase !== 'reconnect' && <button type="button" className="btn" onClick={() => void syncNow()}>Sync now</button>}
        {on && sync.sheetId && <a className="btn no-underline" target="_blank" rel="noreferrer" href={`https://docs.google.com/spreadsheets/d/${sync.sheetId}`}>Open the Sheet</a>}
        <button type="button" className="btn" onClick={() => file.current!.click()}>Import CSV</button>
        <button type="button" className="btn" disabled={!entries.length} onClick={() => void download()}>Export CSV</button>
        <input ref={file} type="file" accept=".csv,text/csv" hidden onChange={(e) => void choose(e.target.files?.[0])} />
      </div>
      {plan && (
        <Small title="Import CSV" onClose={() => setPlan(null)}>
          <p>{plan.entries.length ? `${plan.entries.length} new ${plan.entries.length === 1 ? 'entry' : 'entries'} will be added.` : 'There is nothing new to add.'}{plan.skipped > 0 && ` ${plan.skipped} already here will be skipped.`}</p>
          {plan.accounts.length > 0 && <p>New accounts: {plan.accounts.map((a) => a.name).join(', ')}</p>}
          {plan.categories.length > 0 && <p>New categories: {plan.categories.map((c) => c.name).join(', ')}</p>}
          {plan.problems.length > 0 && (
            <div className="text-alert"><p>{plan.problems.length} {plan.problems.length === 1 ? 'problem' : 'problems'} found. These will not be imported:</p>
              <ul className="max-h-40 list-disc overflow-y-auto pl-5">{plan.problems.slice(0, 50).map((p) => <li key={p}>{p}</li>)}</ul></div>
          )}
          <div className="flex gap-2"><button type="button" className="btn" onClick={() => setPlan(null)}>Cancel</button><button type="button" disabled={!plan.entries.length} className="btn-main flex-1" onClick={() => void apply(plan)}>Import</button></div>
        </Small>
      )}
    </Panel>
  );
}

function Small({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  return (
    <Dialog label={title} onClose={onClose} className="h-fit max-h-[92dvh] w-[min(460px,calc(100vw-24px))] rounded-[28px] bg-[linear-gradient(140deg,#0B4A38,#06231B_60%)]">
      <div className="flex flex-col gap-4 p-6"><h2 className="text-[22px]">{title}</h2>{children}</div>
    </Dialog>
  );
}

function AccountDialog({ account, onClose }: { account: Account | null; onClose: () => void }) {
  const { accounts, repeats } = useData();
  const { toast } = useActions();
  const [name, setName] = useState(account?.name ?? '');
  const [currency, setCurrency] = useState<Currency>(account?.currency ?? 'GBP');
  const [card, setCard] = useState(account?.debitCard ?? true);
  const [problem, setProblem] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const label = name.trim();
    if (!label) return setProblem('Give the account a nickname.');
    if (/\d{6,}/.test(label.replace(/[\s-]/g, ''))) return setProblem('That looks like a card or account number. Use a nickname instead.');
    if (accounts.some((a) => a.id !== account?.id && a.name.toLowerCase() === label.toLowerCase())) return setProblem('You already have an account with that name.');
    await save('accounts', { id: account?.id ?? newId(), name: label, currency, debitCard: card, order: account?.order ?? Math.max(-1, ...accounts.map((a) => a.order)) + 1 });
    onClose();
  };
  const remove = async () => {
    if (repeats.some((r) => r.accountId === account!.id || r.toAccountId === account!.id)) return setProblem('A monthly repeat uses this account. Stop or change that repeat first.');
    await setDeleted('accounts', account!.id, true);
    toast(`${account!.name} removed. Its entries are kept.`, () => void setDeleted('accounts', account!.id, false));
    onClose();
  };
  return (
    <Small title={account ? 'Edit account' : 'Add account'} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4">
        <label className="flex flex-col gap-1">Nickname<input className="field" value={name} maxLength={40} data-first onChange={(e) => setName(e.target.value)} /></label>
        {account ? <p className="text-soft">In {currency === 'GBP' ? 'pounds' : 'rupees'}. The currency cannot be changed later.</p> : <Choice label="Currency" value={currency} onChange={setCurrency} options={[{ id: 'GBP', label: '£ Pounds' }, { id: 'INR', label: '₹ Rupees' }]} />}
        <label className="flex min-h-11 items-center gap-3"><input type="checkbox" className="size-5 accent-pounds" checked={card} onChange={(e) => setCard(e.target.checked)} />Has a debit card</label>
        {problem && <p role="alert" className="text-alert">{problem}</p>}
        <div className="flex gap-2">
          {account && accounts.length > 1 ? <button type="button" className="btn" onClick={() => void remove()}>Remove</button> : <button type="button" className="btn" onClick={onClose}>Cancel</button>}
          <button type="submit" className="btn-main flex-1">Save</button>
        </div>
      </form>
    </Small>
  );
}

function CategoriesDialog({ onClose }: { onClose: () => void }) {
  const { categories, budgets, repeats } = useData();
  const { toast } = useActions();
  const [kind, setKind] = useState<'expense' | 'income'>('expense');
  const [name, setName] = useState('');
  const [problem, setProblem] = useState('');
  const list = categories.filter((c) => c.kind === kind);
  const taken = (label: string, id?: string) => list.some((c) => c.id !== id && c.name.toLowerCase() === label.toLowerCase());
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const label = name.trim();
    if (!label) return setProblem('Type a name first.');
    if (taken(label)) return setProblem('You already have that category.');
    await save('categories', { id: newId(), name: label, kind, order: Math.max(-1, ...list.map((c) => c.order)) + 1 });
    setName('');
    setProblem('');
  };
  const rename = async (c: Category, input: HTMLInputElement) => {
    const label = input.value.trim();
    if (label === c.name) return;
    if (!label || taken(label, c.id)) {
      input.value = c.name;
      return setProblem(label ? 'You already have that category.' : 'A category needs a name.');
    }
    setProblem('');
    await save('categories', { ...c, name: label });
  };
  const remove = async (c: Category) => {
    if (repeats.some((r) => r.category === c.id)) return setProblem(`A monthly repeat uses ${c.name}. Stop or change that repeat first.`);
    if (budgets.some((b) => b.category === c.id)) return setProblem(`${c.name} has a budget. Clear its limit in Budgets first.`);
    setProblem('');
    await setDeleted('categories', c.id, true);
    toast(`${c.name} removed. Its entries are kept.`, () => void setDeleted('categories', c.id, false));
  };
  return (
    <Small title="Categories" onClose={onClose}>
      <Choice label="Category type" value={kind} onChange={(k) => { setKind(k); setProblem(''); }} options={[{ id: 'expense', label: 'Expenses' }, { id: 'income', label: 'Income' }]} />
      <ul className="flex max-h-[46dvh] flex-col gap-2 overflow-y-auto p-1">
        {list.map((c) => (
          <li key={c.id} className="flex items-center gap-2">
            <input aria-label={`Rename ${c.name}`} className="field flex-1" defaultValue={c.name} maxLength={40} onBlur={(e) => void rename(c, e.currentTarget)} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
            <button type="button" className="link" aria-label={`Remove ${c.name}`} disabled={list.length === 1} onClick={() => void remove(c)}>Remove</button>
          </li>
        ))}
      </ul>
      <form onSubmit={(e) => void add(e)} className="flex gap-2"><input aria-label="New category" placeholder="New category" className="field flex-1" value={name} maxLength={40} onChange={(e) => setName(e.target.value)} /><button type="submit" className="btn">Add</button></form>
      {problem && <p role="alert" className="text-alert">{problem}</p>}
      <button type="button" className="btn-main" onClick={onClose}>Done</button>
    </Small>
  );
}
