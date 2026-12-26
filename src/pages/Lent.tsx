import { useRef, useState, type FormEvent } from 'react';
import { newId, save, setDeleted } from '../db';
import { byPerson, formatSplit, initials, sumLoans, type LoanLine } from '../lib/loans';
import { format, isTypable, parseAmount, toText } from '../lib/money';
import { isDate, shortDate } from '../lib/periods';
import { total, view } from '../lib/summary';
import { useData } from '../ui/data';
import { Dialog, Panel, SplitBar, useActions } from '../ui/shared';

const reason = (l: LoanLine) => l.note || 'Reason not noted';

export function Lent() {
  const { loans, settings } = useData();
  const { openForm } = useActions();
  const [open, setOpen] = useState<string | null>(null);
  const [picked, setPicked] = useState('');
  const side = useRef<HTMLDivElement>(null);
  const sums = sumLoans(loans);
  const lent = total(view(sums.lent, 'both', settings.rate));
  const back = view(sums.paid, 'both', settings.rate);
  const owing = loans.filter((l) => l.left > 0);
  const current = owing.find((l) => l.id === picked) ?? owing[0];
  const opened = loans.find((l) => l.id === open);

  // Wide screens have the form at the side. Smaller ones open it on top.
  const choose = (l: LoanLine) => {
    if (l.left > 0 && matchMedia('(min-width: 1024px)').matches) {
      setPicked(l.id);
      setTimeout(() => side.current?.querySelector('input')?.focus());
    } else setOpen(l.id);
  };
  const lend = (className: string) => <button type="button" className={`btn-main ${className}`} onClick={() => openForm({ lend: true })}>Lend money</button>;
  const th = 'border-b border-white/35 py-2.5 font-medium text-soft';
  const td = 'border-b border-white/15 py-2';

  return (
    <>
      <div className="flex items-center gap-1">
        <a href="#/overview" aria-label="Back to Overview" className="grid size-11 place-items-center md:hidden">
          <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M13 4l-7 7 7 7" /></svg>
        </a>
        <h1 className="text-[27px] leading-tight md:ml-1.5 md:text-[38px]">Money lent</h1>
      </div>

      <Panel>
        {loans.length ? (
          <>
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="text-soft">Owed to you</p>
                <p className={`leading-none font-semibold tracking-tight ${sums.left.GBP && sums.left.INR ? 'text-[34px] md:text-[56px]' : 'text-[50px] md:text-[76px]'}`}>{formatSplit(sums.left)}</p>
              </div>
              {lend('max-md:hidden')}
            </div>
            <SplitBar tall a={back.GBP / lent} b={back.INR / lent} />
            <p className="text-soft">{formatSplit(sums.paid)} paid back of {formatSplit(sums.lent)}</p>
          </>
        ) : (
          <div className="flex flex-col items-start gap-4">
            <p className="text-soft">Keep track of money you lend to friends and family, and what they have paid back. For older loans, use the real date so this month stays right.</p>
            {lend('')}
          </div>
        )}
      </Panel>

      {loans.length > 0 && (
        <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-6">
          <div className="flex min-w-0 flex-col gap-4 md:gap-6">
            {byPerson(loans).map((p) => {
              const due = p.loans.filter((l) => l.left > 0);
              const done = p.loans.filter((l) => !l.left);
              return (
                <Panel key={p.name.toLowerCase()} className="gap-2!">
                  <div className="flex items-center gap-3">
                    <span aria-hidden="true" className="avatar">{initials(p.name)}</span>
                    <h2 className="min-w-0 flex-1 text-xl break-words">{p.name}</h2>
                    <strong className="text-right text-xl font-semibold md:text-2xl">{due.length ? formatSplit(p.left) : 'All paid back'}</strong>
                  </div>
                  {due.length > 0 && (
                    <>
                      <ul className="md:hidden">{due.map((l) => <Row key={l.id} loan={l} onPick={() => choose(l)} />)}</ul>
                      <table className="w-full table-fixed border-separate border-spacing-0 text-left max-md:hidden">
                        <thead><tr>
                          <th scope="col" className={`${th} w-[27%]`}>Reason</th><th scope="col" className={`${th} w-[12%]`}>Date</th><th scope="col" className={`${th} w-[16%] text-right`}>Lent</th>
                          <th scope="col" className={`${th} w-[17%] text-right`}>Paid back</th><th scope="col" className={`${th} w-[16%] text-right`}>Still owed</th><th scope="col" className={`${th} w-[12%] text-right`}>Money back</th>
                        </tr></thead>
                        <tbody>{due.map((l) => (
                          <tr key={l.id}>
                            <th scope="row" className={`${td} truncate pr-3 font-medium`}><button type="button" className="min-h-11 max-w-full truncate" aria-label={`Open ${reason(l)}`} onClick={() => setOpen(l.id)}>{reason(l)}</button></th>
                            <td className={`${td} text-soft`}>{shortDate(l.date)}</td>
                            <td className={`${td} text-right`}>{format(l.amount, l.currency)}</td>
                            <td className={`${td} text-right text-soft`}>{l.paid ? format(l.paid, l.currency) : 'Nothing yet'}</td>
                            <td className={`${td} text-right font-semibold`}>{format(l.left, l.currency)}</td>
                            <td className={`${td} text-right`}><button type="button" className="link" aria-label={`Record money back for ${reason(l)}`} onClick={() => choose(l)}>Record</button></td>
                          </tr>
                        ))}</tbody>
                      </table>
                    </>
                  )}
                  {done.length > 0 && (
                    <details>
                      <summary className="flex min-h-11 cursor-pointer items-center text-soft underline">{done.length} paid back in full</summary>
                      <ul>{done.map((l) => <Row key={l.id} loan={l} onPick={() => choose(l)} />)}</ul>
                    </details>
                  )}
                </Panel>
              );
            })}
            {lend('w-full md:hidden')}
          </div>
          {current && (
            <div ref={side} className="max-lg:hidden">
              <Panel title="Money back">
                <label className="flex flex-col gap-0.5 text-[15px]">For
                  <select className="field text-[17px] text-ellipsis" value={current.id} onChange={(e) => setPicked(e.target.value)}>
                    {owing.map((l) => <option key={l.id} value={l.id}>{l.person}: {reason(l)}, {format(l.left, l.currency)}</option>)}
                  </select>
                </label>
                <PaybackForm key={`${current.id}-${current.left}`} loan={current} />
              </Panel>
            </div>
          )}
        </div>
      )}
      {opened && <LoanDialog loan={opened} onClose={() => setOpen(null)} />}
    </>
  );
}

function Row({ loan: l, onPick }: { loan: LoanLine; onPick: () => void }) {
  return (
    <li className="border-t border-white/20">
      <button type="button" onClick={onPick} className="flex w-full justify-between gap-3 py-2.5 text-left">
        <span className="min-w-0"><span className="block truncate font-medium">{reason(l)}</span><span className="block text-[15px] text-soft">{l.paid && l.left ? `${format(l.paid, l.currency)} back of ${format(l.amount, l.currency)}` : `Lent ${shortDate(l.date)}`}</span></span>
        <strong className="font-semibold whitespace-nowrap">{l.left ? format(l.left, l.currency) : format(l.amount, l.currency)}</strong>
      </button>
    </li>
  );
}

function LoanDialog({ loan, onClose }: { loan: LoanLine; onClose: () => void }) {
  const { openForm, toast } = useActions();
  return (
    <Dialog label="Money back" onClose={onClose} className="h-fit max-h-[94dvh] w-full rounded-t-[32px] bg-[linear-gradient(140deg,#0C6A50,#06231B_70%)] max-md:mb-0! md:w-[440px] md:rounded-[32px]">
      <div className="flex flex-col gap-3.5 px-[18px] pt-4 pb-[max(24px,env(safe-area-inset-bottom))]">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="avatar">{initials(loan.person)}</span>
          <div className="min-w-0 flex-1"><h2 className="text-[21px] leading-tight">{loan.left ? 'Money back' : 'Paid back'}</h2><p className="truncate text-soft">{loan.person}, {reason(loan)}</p></div>
          <button type="button" aria-label="Close" onClick={onClose} className="glass grid size-11 flex-none place-items-center rounded-full">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 4l14 14M18 4L4 18" /></svg>
          </button>
        </div>
        {loan.left > 0 && <PaybackForm loan={loan} onSaved={onClose} />}
        {loan.paybacks.length > 0 && (
          <div>
            <h3 className="text-soft">Already paid back</h3>
            <ul>{loan.paybacks.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3">
                <span>{shortDate(p.date)}, <strong className="font-semibold">{format(p.amount, loan.currency)}</strong></span>
                <button type="button" className="link" aria-label={`Remove ${format(p.amount, loan.currency)} from ${shortDate(p.date)}`}
                  onClick={() => { void setDeleted('paybacks', p.id, true); toast('Payment removed', () => void setDeleted('paybacks', p.id, false)); onClose(); }}>Remove</button>
              </li>
            ))}</ul>
          </div>
        )}
        <button type="button" className="link self-center" onClick={() => { onClose(); openForm({ loan }); }}>Edit or delete this loan</button>
      </div>
    </Dialog>
  );
}

function PaybackForm({ loan, onSaved }: { loan: LoanLine; onSaved?: () => void }) {
  const { accounts, today } = useData();
  const { toast } = useActions();
  const choices = accounts.filter((a) => a.currency === loan.currency);
  const [text, setAmount] = useState(toText(loan.left));
  const [accountId, setAccountId] = useState((choices.find((a) => a.id === loan.accountId) ?? choices[0])?.id ?? '');
  const [date, setDate] = useState(today);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const setText = (v: string) => { setAmount(v); setProblem(''); };
  const amount = parseAmount(text) ?? 0;
  const rest = loan.left - amount;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    if (!amount) return setProblem('Enter an amount above zero.');
    if (rest < 0) return setProblem(`Only ${format(loan.left, loan.currency)} is still owed.`);
    if (!accountId) return setProblem(`Add a ${loan.currency === 'GBP' ? 'pounds' : 'rupees'} account in Settings first.`);
    if (!isDate(date)) return setProblem('Choose a date.');
    if (date < loan.date) return setProblem(`This was lent on ${shortDate(loan.date)}, so choose that day or later.`);
    setBusy(true);
    try {
      await save('paybacks', { id: newId(), loanId: loan.id, date, amount, accountId });
      toast(rest ? `Saved. ${format(rest, loan.currency)} still owed` : 'Saved. This loan is paid back');
      onSaved?.();
    } catch (err) {
      console.error(err);
      setBusy(false);
      setProblem('This could not be saved. Your device may be out of space.');
    }
  };

  return (
    <form onSubmit={(e) => void submit(e)} noValidate className="flex flex-col gap-3.5">
      <label className="flex flex-col gap-0.5 text-[15px]">Amount received, in {loan.currency === 'GBP' ? 'pounds' : 'rupees'}
        <input inputMode="decimal" className="field h-[58px] text-[28px] font-semibold" value={text} onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ''); if (isTypable(v)) setText(v); }} />
      </label>
      <div className="flex gap-2">
        <button type="button" className="btn flex-1 px-2" onClick={() => setText(toText(loan.left))}>All {format(loan.left, loan.currency)}</button>
        <button type="button" className="btn flex-1 px-2" onClick={() => setText(toText(Math.round(loan.left / 2)))}>Half</button>
      </div>
      <div className="grid grid-cols-[minmax(0,1fr)_148px] gap-2">
        <label className="flex flex-col gap-0.5 text-[15px]">Paid into
          <select className="field text-[17px] text-ellipsis" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
            {choices.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-0.5 text-[15px]">Date<input type="date" className="field px-2.5 text-base" value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </div>
      {problem ? <p role="alert" className="font-medium text-alert">{problem}</p> : <p className="text-soft">{!amount ? 'Enter what you got back' : rest > 0 ? `${format(rest, loan.currency)} still owed after this` : rest === 0 ? 'This clears it' : 'That is more than is owed'}</p>}
      <button type="submit" disabled={busy} className="btn-main min-h-[54px] text-[19px]">Save</button>
    </form>
  );
}
