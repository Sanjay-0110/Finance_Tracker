import { useState } from 'react';
import { periodName, periodOf, shortDate } from '../lib/periods';
import type { Mode } from '../lib/types';
import { useData } from '../ui/data';
import { Badge, Choice, EntryRows, modeOptions, Panel, signed, useActions, useLabels } from '../ui/shared';

const STEP = 100;

export function Entries() {
  const { entries, accounts, categories, settings, today } = useData();
  const { openForm } = useActions();
  const l = useLabels();
  const now = periodOf(today, settings.monthStart);
  const [mode, setMode] = useState<Mode>('both');
  const [q, setQ] = useState('');
  const [month, setMonth] = useState(now);
  const [cat, setCat] = useState('');
  const [acc, setAcc] = useState('');
  const [limit, setLimit] = useState(STEP);

  const months = [...new Set([now, ...entries.map((e) => periodOf(e.date, settings.monthStart))])].sort().reverse();
  const words = q.trim().toLowerCase();
  const found = entries.filter((e) =>
    (!month || periodOf(e.date, settings.monthStart) === month) &&
    (mode === 'both' || e.currency === mode || e.kind === 'transfer') &&
    (!cat || (cat === 'transfer' ? e.kind === 'transfer' : e.category === cat)) &&
    (!acc || e.accountId === acc || e.toAccountId === acc) &&
    (!words || `${e.note} ${l.category(e)}`.toLowerCase().includes(words)));
  const shown = found.slice(0, limit);
  const count = !entries.length ? 'No entries yet.' : !found.length ? 'No entries match. Try a different month, search or filter.' : `${found.length} ${found.length === 1 ? 'entry' : 'entries'}`;
  const th = 'border-b border-white/35 py-2.5 font-medium text-soft';
  const td = 'border-b border-white/15 py-2.5';

  return (
    <>
      <h1 className="ml-1.5 text-[27px] leading-tight md:text-[38px]">Entries</h1>
      <section aria-label="Find entries" className="glass flex flex-wrap gap-2.5 rounded-[28px] p-3.5">
        <input type="search" aria-label="Search entries" placeholder="Search notes" value={q} onChange={(e) => setQ(e.target.value)} className="field flex-[1_1_100%] md:flex-[2_1_180px]" />
        <select aria-label="Month" value={month} onChange={(e) => setMonth(e.target.value)} className="field flex-[1_1_100%] md:flex-[1_1_150px]">
          <option value="">All months</option>
          {months.map((m) => <option key={m} value={m}>{periodName(m, settings.monthStart, true)}</option>)}
        </select>
        <select aria-label="Category" value={cat} onChange={(e) => setCat(e.target.value)} className="field flex-[1_1_130px]">
          <option value="">All categories</option>
          <optgroup label="Expenses">{categories.filter((c) => c.kind === 'expense').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          <optgroup label="Income">{categories.filter((c) => c.kind === 'income').map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
          <option value="transfer">Transfers</option>
        </select>
        <select aria-label="Account" value={acc} onChange={(e) => setAcc(e.target.value)} className="field flex-[1_1_130px]">
          <option value="">All accounts</option>
          {accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </select>
        <Choice label="Currency shown" className="w-full lg:w-auto" value={mode} onChange={setMode} options={[...modeOptions]} />
      </section>

      <Panel className="gap-1!">
        <p role="status" className="text-soft">{count}</p>
        <div className="md:hidden"><EntryRows entries={shown} /></div>
        {shown.length > 0 && (
          <table className="w-full table-fixed border-separate border-spacing-0 text-left max-md:hidden">
            <thead><tr>
              <th scope="col" className={`${th} w-[10%]`}>Date</th><th scope="col" className={`${th} w-[32%]`}>Note</th><th scope="col" className={`${th} w-[15%]`}>Category</th>
              <th scope="col" className={`${th} w-[19%]`}>Account</th><th scope="col" className={`${th} w-[16%] text-right`}>Amount</th><th scope="col" className={`${th} w-[8%] text-right`}>Change</th>
            </tr></thead>
            <tbody>
              {shown.map((e) => (
                <tr key={e.id}>
                  <td className={`${td} text-soft`}>{shortDate(e.date)}</td>
                  <th scope="row" className={`${td} pr-4 font-medium`}>
                    <div className="flex items-center gap-3.5"><Badge item={e} /><div className="min-w-0"><div className="truncate">{l.title(e)}</div>{e.repeatId && <div className="text-[15px] font-normal text-[#FFDD8F]">Repeats monthly</div>}</div></div>
                  </th>
                  <td className={`${td} pr-3 text-soft`}>{l.category(e)}</td>
                  <td className={`${td} pr-3 text-soft`}>{l.account(e)}</td>
                  <td className={`${td} text-right font-semibold`}>{signed(e)}{e.kind === 'transfer' && <div className="text-[15px] font-normal text-soft">{l.received(e)}</div>}</td>
                  <td className={`${td} text-right`}><button type="button" className="link" aria-label={`Edit ${l.title(e)}`} onClick={() => openForm({ entry: e })}>Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {found.length > limit && <button type="button" className="btn mt-3 self-center" onClick={() => setLimit(limit + STEP)}>Show more</button>}
        {!entries.length && <button type="button" className="btn mt-2 self-start" onClick={() => openForm()}>Add your first entry</button>}
      </Panel>
    </>
  );
}
