import { useState, type FormEvent } from 'react';
import { addDueRepeats, db, newId, save, setDeleted } from '../db';
import { convert, format, groupTyped, isTypable, parseAmount, symbol, toText } from '../lib/money';
import { isDate } from '../lib/periods';
import { byPerson } from '../lib/loans';
import { repeatEntryId } from '../lib/repeats';
import type { Currency, Kind } from '../lib/types';
import { useData } from './data';
import { Choice, Dialog, useActions, type FormTarget } from './shared';

const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', 'del'];

export function EntryForm({ target, onClose }: { target: FormTarget; onClose: () => void }) {
  const { accounts, categories, loans, settings, today, accountName } = useData();
  const { toast } = useActions();
  const from = target.entry ?? target.repeat;
  const loan = target.loan;
  const old = from ?? loan;
  const editingRepeat = !!target.repeat;
  const isRepeat = editingRepeat || !!target.asRepeat;

  const [kind, setKind] = useState<Kind | 'lent'>(loan || target.lend ? 'lent' : from?.kind ?? 'expense');
  const [text, setText] = useState(old ? toText(old.amount) : '');
  const [accountId, setAccountId] = useState(old?.accountId ?? accounts[0]?.id ?? '');
  const account = accounts.find((a) => a.id === accountId);
  const currency: Currency = account?.currency ?? old?.currency ?? 'GBP';
  const otherAccount = (id: string) => (accounts.find((a) => a.id !== id && a.currency !== accounts.find((x) => x.id === id)?.currency) ?? accounts.find((a) => a.id !== id))?.id ?? '';
  const [toId, setToId] = useState(from?.toAccountId || otherAccount(accountId));
  const toCurrency: Currency = accounts.find((a) => a.id === toId)?.currency ?? currency;
  const [arrives, setArrives] = useState<string | null>(from?.kind === 'transfer' ? toText(from.toAmount) : null);
  const [category, setCategory] = useState(from?.category ?? '');
  const [allCats, setAllCats] = useState(false);
  const [date, setDate] = useState(target.entry?.date ?? target.repeat?.start ?? loan?.date ?? today);
  const [day, setDay] = useState(target.repeat?.day ?? 1);
  const [note, setNote] = useState(old?.note ?? '');
  const [monthly, setMonthly] = useState(isRepeat);
  const known = byPerson(loans).map((p) => p.name).slice(0, 5);
  const [person, setPerson] = useState(loan?.person ?? known[0] ?? '');
  const [newPerson, setNewPerson] = useState(!known.length);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);

  const amount = parseAmount(text);
  const autoArrives = amount ? convert(amount, currency, toCurrency, settings.rate) : 0;
  const cats = categories.filter((c) => c.kind === (kind === 'income' ? 'income' : 'expense'));
  const chosen = cats.find((c) => c.id === category) ?? cats[0];
  const short = cats.length > 6 && !allCats;
  const shown = short ? cats.slice(0, 5) : cats;
  if (short && chosen && !shown.includes(chosen)) shown[4] = chosen;
  const kinds = (['expense', 'income', 'lent', 'transfer'] as const).filter((k) =>
    loan ? k === 'lent' : k === 'lent' ? !from && !target.asRepeat : k !== 'transfer' || settings.transfers || from?.kind === 'transfer');

  const type = (next: string) => isTypable(next) && setText(next);
  const press = (k: string) => (k === 'del' ? setText(text.slice(0, -1)) : type(text === '0' && k !== '.' ? k : !text && k === '.' ? '0.' : text + k));
  const pickAccount = (id: string) => {
    setAccountId(id);
    setArrives(null);
    if (id === toId) setToId(otherAccount(id));
  };
  const pickCurrency = (c: Currency) => {
    if (c === currency) return;
    if (kind === 'transfer' && toCurrency === c) {
      setAccountId(toId);
      setToId(accountId);
      setArrives(null);
    } else pickAccount(accounts.find((a) => a.currency === c)!.id);
  };

  const dateField = editingRepeat ? (
    <label className="flex flex-col gap-0.5 text-[15px]">Day of month
      <select value={day} onChange={(e) => setDay(Number(e.target.value))} className="field text-[17px] text-ellipsis">
        {Array.from({ length: 31 }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
      </select>
    </label>
  ) : (
    <DateField label={isRepeat ? 'First date' : 'Date'} value={date} onChange={setDate} />
  );

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;
    if (kind === 'lent') return submitLoan();
    const transfer = kind === 'transfer';
    const toAmount = !transfer ? 0 : arrives === null ? autoArrives : parseAmount(arrives) ?? 0;
    if (!amount) return setProblem('Enter an amount above zero.');
    if (!account) return setProblem('Choose an account. You can add one in Settings.');
    if (transfer && !accounts.some((a) => a.id === toId && a.id !== accountId)) return setProblem('Choose a different account to receive the money.');
    if (transfer && !toAmount) return setProblem('Enter the amount that arrives.');
    if (!transfer && !chosen) return setProblem('Add a category in Settings first.');
    if (!isDate(date)) return setProblem('Choose a date.');
    setBusy(true);
    const money = { kind, amount, currency, accountId, note: note.trim(), category: transfer ? '' : chosen!.id, toAccountId: transfer ? toId : '', toAmount };
    try {
      if (editingRepeat) {
        await save('repeats', { id: target.repeat!.id, ...money, start: target.repeat!.start, day });
        toast('Repeat updated. Entries already added stay as they are.');
      } else if (monthly && !target.entry) {
        const id = newId();
        await db.transaction('rw', db.repeats, db.entries, async () => {
          await save('repeats', { id, ...money, start: date, day: Number(date.slice(8)) });
          if (date <= today) await save('entries', { id: repeatEntryId(id, date.slice(0, 7)), ...money, date, repeatId: id });
        });
        await addDueRepeats();
        toast('Monthly repeat saved');
      } else {
        await save('entries', { id: target.entry?.id ?? newId(), ...money, date, repeatId: target.entry?.repeatId ?? '' });
        toast(`${kind === 'expense' ? 'Expense' : kind === 'income' ? 'Income' : 'Transfer'} saved`);
      }
      void navigator.storage?.persist?.();
      onClose();
    } catch (err) {
      console.error(err);
      setBusy(false);
      setProblem('This could not be saved. Your device may be out of space.');
    }
  }

  async function submitLoan() {
    const line = loans.find((l) => l.id === loan?.id);
    const name = person.trim();
    if (!amount) return setProblem('Enter an amount above zero.');
    if (!name) return setProblem('Enter who you lent it to.');
    if (!account) return setProblem('Choose an account. You can add one in Settings.');
    if (!isDate(date)) return setProblem('Choose a date.');
    if (line?.paid && currency !== line.currency) return setProblem('Some of this is already paid back, so its currency cannot change.');
    if (line && amount < line.paid) return setProblem(`${format(line.paid, line.currency)} is already paid back, so the loan cannot be smaller than that.`);
    setBusy(true);
    try {
      await save('loans', { id: loan?.id ?? newId(), person: name, date, amount, currency, accountId, note: note.trim() });
      toast(loan ? 'Loan updated' : 'Money lent saved');
      void navigator.storage?.persist?.();
      onClose();
    } catch (err) {
      console.error(err);
      setBusy(false);
      setProblem('This could not be saved. Your device may be out of space.');
    }
  }

  async function remove() {
    if (loan) {
      await setDeleted('loans', loan.id, true);
      toast('Loan deleted', () => void setDeleted('loans', loan.id, false));
      return onClose();
    }
    const [table, id] = editingRepeat ? (['repeats', target.repeat!.id] as const) : (['entries', target.entry!.id] as const);
    await setDeleted(table, id, true);
    toast(editingRepeat ? 'Repeat stopped' : 'Entry deleted', () => void setDeleted(table, id, false));
    onClose();
  }

  const heading = loan ? 'Edit loan' : editingRepeat ? 'Edit repeat' : target.entry ? 'Edit entry' : target.asRepeat ? 'Add repeating entry' : 'Add entry';
  return (
    <Dialog label={heading} onClose={onClose} className="h-dvh w-full bg-[linear-gradient(120deg,#04140F_35%,#0B6B50_70%,#7A5A12)] md:h-fit md:max-h-[96dvh] md:w-[440px] md:rounded-[34px]">
      <form onSubmit={submit} noValidate className="flex min-h-full flex-col justify-between gap-2.5 px-4 pt-3.5 pb-[max(18px,env(safe-area-inset-bottom))]">
        <div className="flex items-center justify-between pl-1.5">
          <h1 className="text-[22px]">{heading}</h1>
          <button type="button" aria-label="Close" onClick={onClose} className="glass grid size-11 place-items-center rounded-full">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 4l14 14M18 4L4 18" /></svg>
          </button>
        </div>

        <div className={`flex flex-col gap-2.5 rounded-[28px] p-2.5 pb-3.5 ${currency === 'GBP' ? 'bg-[linear-gradient(140deg,#0C8561,#075440)]' : 'bg-[linear-gradient(140deg,#9A6A08,#634203)]'}`} style={{ boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.5), 0 18px 40px rgb(0 0 0 / 0.4)' }}>
          <Choice label="Type" className="text-base [&>button]:px-1.5" value={kind} onChange={(k) => { setKind(k); setCategory(''); setAllCats(false); }} options={kinds.map((k) => ({ id: k, label: k[0].toUpperCase() + k.slice(1) }))} />
          <div className="flex items-center gap-2.5 pl-2.5">
          <label className="flex min-w-0 flex-1 items-baseline text-[clamp(40px,14vw,58px)] leading-[1.05] font-semibold tracking-tight">
            <span className="sr-only">Amount in {currency === 'GBP' ? 'pounds' : 'rupees'}</span>
            <span aria-hidden="true">{symbol(currency)}</span>
            <input value={groupTyped(text, currency)} onChange={(e) => type(e.target.value.replace(/[^\d.]/g, ''))} data-first placeholder="0" autoComplete="off"
              inputMode={matchMedia('(pointer: coarse)').matches ? 'none' : 'decimal'} className="field-sizing-content max-w-full min-w-[1ch] bg-transparent outline-none! placeholder:text-white/70" />
          </label>
            <Choice label="Currency" className="w-[98px] flex-none text-xl [&>button]:px-0!" value={currency} onChange={pickCurrency}
              options={(['GBP', 'INR'] as const).map((c) => ({ id: c, label: symbol(c), name: c === 'GBP' ? 'Pounds' : 'Rupees', disabled: !accounts.some((a) => a.currency === c) }))} />
          </div>
        </div>

        {kind === 'lent' ? (
          <div className="glass flex flex-col gap-2.5 rounded-3xl px-4 py-3">
            <div role="group" aria-label="Lent to" className="flex flex-col gap-1.5">
              <span className="text-[15px]">Lent to</span>
              {known.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {known.map((n) => <button key={n} type="button" aria-pressed={!newPerson && person === n} onClick={() => { setPerson(n); setNewPerson(false); }} className={`min-h-11 max-w-full flex-auto truncate rounded-full border border-white/35 px-3 font-medium ${!newPerson && person === n ? 'bg-white text-deep' : 'bg-[rgb(6_30_24/0.7)]'}`}>{n}</button>)}
                  <button type="button" aria-pressed={newPerson} onClick={() => { setPerson(''); setNewPerson(true); }} className={`min-h-11 flex-auto rounded-full border border-white/35 px-3 font-medium ${newPerson ? 'bg-white text-deep' : 'bg-[rgb(6_30_24/0.7)]'}`}>New person</button>
                </div>
              )}
              {newPerson && <input aria-label="Their name" placeholder="Their name" maxLength={40} value={person} onChange={(e) => setPerson(e.target.value)} className="field" />}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_148px] gap-2">
              <label className="flex flex-col gap-0.5 text-[15px]">Paid from
                <select value={account ? accountId : ''} onChange={(e) => pickAccount(e.target.value)} className="field text-[17px] text-ellipsis">
                  {!account && <option value="">{old ? `${accountName(accountId)} (removed)` : 'Choose'}</option>}
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.debitCard ? ', debit card' : ''}</option>)}
                </select>
              </label>
              {dateField}
            </div>
            <p className="text-[15px] text-soft">Not counted as spending. Lowers what you have left this month until it is paid back.</p>
          </div>
        ) : kind !== 'transfer' ? (
          <div className="flex flex-col gap-2.5">
            <div role="group" aria-label="Category" className="grid grid-cols-3 gap-2">
              {shown.map((c) => (
                <button key={c.id} type="button" aria-pressed={c.id === chosen?.id} onClick={() => setCategory(c.id)}
                  className={`min-h-11 truncate rounded-full border border-white/35 px-1.5 font-medium ${c.id === chosen?.id ? 'bg-white text-deep' : 'bg-[rgb(6_30_24/0.7)]'}`}>{c.name}</button>
              ))}
              {short && <button type="button" onClick={() => setAllCats(true)} className="min-h-11 rounded-full border border-white/35 bg-[rgb(6_30_24/0.7)] font-medium">More</button>}
            </div>
            <div className="grid grid-cols-[minmax(0,1fr)_148px] gap-2">
              <label className="flex flex-col gap-0.5 text-[15px]">{kind === 'income' ? 'Paid into' : 'Paid from'}
                <select value={account ? accountId : ''} onChange={(e) => pickAccount(e.target.value)} className="field text-[17px] text-ellipsis">
                  {!account && <option value="">{from ? `${accountName(accountId)} (removed)` : 'Choose'}</option>}
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}{a.debitCard ? ', debit card' : ''}</option>)}
                </select>
              </label>
              {dateField}
            </div>
          </div>
        ) : (
          <div className="glass flex flex-col gap-2.5 rounded-3xl px-4 py-3">
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col gap-0.5 text-[15px]">From
                <select value={account ? accountId : ''} onChange={(e) => pickAccount(e.target.value)} className="field text-[17px] text-ellipsis">
                  {!account && <option value="">Choose</option>}
                  {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[15px]">To
                <select value={accounts.some((a) => a.id === toId) ? toId : ''} onChange={(e) => { setToId(e.target.value); setArrives(null); }} className="field text-[17px] text-ellipsis">
                  {!accounts.some((a) => a.id === toId) && <option value="">Choose</option>}
                  {accounts.filter((a) => a.id !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </select>
              </label>
              <label className="flex flex-col gap-0.5 text-[15px]">Arrives, in {toCurrency === 'GBP' ? 'pounds' : 'rupees'}
                <input inputMode="decimal" className="field text-[17px]" value={arrives ?? (autoArrives ? toText(autoArrives) : '')} placeholder="0"
                  onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ''); if (isTypable(v)) setArrives(v); }} />
              </label>
              {dateField}
            </div>
            <p className="text-[15px] text-soft">{currency === toCurrency ? '' : `At £1 = ₹${settings.rate}, ${format(autoArrives, toCurrency)}. `}Not counted as spending.</p>
          </div>
        )}

        <div className="flex gap-2">
          <input aria-label="Note" placeholder={kind === 'lent' ? 'What is it for?' : 'Note (optional)'} maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} className="field flex-1" />
          {!from && !target.asRepeat && kind !== 'lent' && (
            <button type="button" aria-pressed={monthly} onClick={() => setMonthly(!monthly)} className={`h-[46px] w-[148px] rounded-2xl border border-white/50 font-medium ${monthly ? 'bg-white text-deep' : 'bg-[rgb(6_30_24/0.7)]'}`}>Repeat monthly</button>
          )}
        </div>
        {target.entry?.repeatId && <p className="px-1.5 text-[15px] text-soft">This came from a monthly repeat. Changes here affect this month only.</p>}

        <div role="group" aria-label="Number pad" className="glass grid grid-cols-3 gap-[5px] rounded-[26px] p-[7px] md:hidden">
          {keys.map((k) => (
            <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'del' ? 'Delete last digit' : k === '.' ? 'Decimal point' : k} className="h-[46px] rounded-[19px] bg-white/10 text-2xl font-medium active:bg-white/30">{k === 'del' ? '⌫' : k}</button>
          ))}
        </div>

        <div className="flex flex-col gap-2">
          {problem && <p role="alert" className="text-center font-medium text-alert">{problem}</p>}
          <div className="flex gap-2">
            {old && <button type="button" onClick={() => void remove()} className="btn min-h-[54px]">{editingRepeat ? 'Stop repeat' : 'Delete'}</button>}
            <button type="submit" disabled={busy} className="btn-main min-h-[54px] flex-1 text-[19px]">{old ? 'Save changes' : isRepeat ? 'Save repeat' : kind === 'lent' ? 'Save money lent' : `Save ${kind}`}</button>
          </div>
        </div>
      </form>
    </Dialog>
  );
}

function DateField({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="flex flex-col gap-0.5 text-[15px]">{label}
      <input type="date" value={value} onChange={(e) => onChange(e.target.value)} className="field w-full px-2.5 text-base" />
    </label>
  );
}
