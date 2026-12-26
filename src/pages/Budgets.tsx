import { useState } from 'react';
import { save, setDeleted } from '../db';
import { format, groupTyped, isTypable, parseAmount, symbol, toText } from '../lib/money';
import { periodName, periodOf } from '../lib/periods';
import { budgetLines, total, totals } from '../lib/summary';
import type { Currency } from '../lib/types';
import { useData } from '../ui/data';
import { Choice, Panel, SplitBar } from '../ui/shared';

export function Budgets() {
  const { entries, budgets, categories, settings, today, categoryName } = useData();
  const [cur, setCur] = useState<Currency>('GBP');
  const [adding, setAdding] = useState<string[]>([]);
  const period = periodOf(today, settings.monthStart);
  const { byCategory } = totals(entries, period, settings.monthStart);
  const lines = budgetLines(byCategory, budgets, cur, settings.rate);
  const order = new Map(categories.map((c, i) => [c.id, i]));
  lines.sort((a, b) => (order.get(a.category) ?? 99) - (order.get(b.category) ?? 99));
  const limit = lines.reduce((s, l) => s + l.limit, 0);
  const spent = lines.reduce((s, l) => s + total(l.spent), 0);
  const has = new Set(lines.map((l) => l.category));
  const fresh = adding.filter((id) => !has.has(id));
  const unset = categories.filter((c) => c.kind === 'expense' && !has.has(c.id) && !fresh.includes(c.id));

  const setLimitFor = async (category: string, value: number) => {
    const id = `${cur}-${category}`;
    if (value > 0) await save('budgets', { id, currency: cur, category, limit: value });
    else if (has.has(category)) await setDeleted('budgets', id, true);
    setAdding((a) => a.filter((x) => x !== category));
  };
  const share = (used: number, of: number) => (cur === 'GBP' ? { a: used / Math.max(of, 1), b: 0 } : { a: 0, b: used / Math.max(of, 1) });

  return (
    <>
      <h1 className="ml-1.5 text-[27px] leading-tight md:text-[38px]">Budgets</h1>
      <Panel>
        <div className="flex flex-wrap items-center justify-between gap-3.5">
          <div>
            <p className="text-[46px] leading-none font-semibold tracking-tight md:text-[64px]">{format(Math.abs(limit - spent), cur)}</p>
            <p className="pt-1.5 text-soft">{limit ? `${spent > limit ? 'over' : 'left of'} ${format(limit, cur)} budgeted for ${periodName(period, settings.monthStart)}` : 'No limits set yet'}</p>
          </div>
          <Choice label="Currency shown" className="w-full sm:w-auto" value={cur} onChange={(c) => { setCur(c); setAdding([]); }} options={[{ id: 'GBP', label: '£ Pounds' }, { id: 'INR', label: '₹ Rupees' }]} />
        </div>
        <SplitBar tall {...share(spent, limit)} />
      </Panel>
      {(lines.length > 0 || fresh.length > 0) && (
        <Panel title="Monthly limits">
          <div className="grid gap-x-12 gap-y-4 lg:grid-cols-2">
            {[...lines, ...fresh.map((category) => ({ category, limit: 0, spent: byCategory.get(category) ?? { GBP: 0, INR: 0 }, over: false }))].map((l) => {
              const used = l.spent[cur];
              const left = l.limit - used;
              return (
                <div key={cur + l.category} className="flex items-center gap-4">
                  <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                    <div className="flex flex-wrap justify-between gap-x-3">
                      <span className="font-semibold">{categoryName(l.category)}</span>
                      <span className={l.over ? 'text-alert' : 'text-soft'}>{!l.limit ? 'Type a limit' : left < 0 ? `${format(-left, cur)} over` : left === 0 ? 'All used' : `${format(left, cur)} left`}</span>
                    </div>
                    <SplitBar {...share(used, l.limit)} />
                  </div>
                  <LimitInput name={categoryName(l.category)} value={l.limit} currency={cur} onSave={(v) => void setLimitFor(l.category, v)} />
                </div>
              );
            })}
          </div>
          <p className="text-base text-soft">Clear a limit to remove it.</p>
        </Panel>
      )}
      {unset.length > 0 && (
        <Panel title="No limit yet">
          <div className="flex flex-wrap gap-2.5">
            {unset.map((c) => <button key={c.id} type="button" className="btn" onClick={() => setAdding([...adding, c.id])}>Set {c.name} limit</button>)}
          </div>
        </Panel>
      )}
    </>
  );
}

function LimitInput({ name, value, currency, onSave }: { name: string; value: number; currency: Currency; onSave: (v: number) => void }) {
  const [text, setText] = useState<string | null>(null);
  const saved = value ? toText(value) : '';
  const commit = () => {
    if (text !== null && text !== saved) onSave(parseAmount(text) ?? 0);
    else if (!value) onSave(0);
    setText(null);
  };
  return (
    <label className="flex flex-none items-center gap-1.5">
      <span aria-hidden="true">{symbol(currency)}</span>
      <input inputMode="decimal" aria-label={`${name} monthly limit`} autoFocus={!value} className="field w-[96px] md:w-[110px]" value={text ?? groupTyped(saved, currency)}
        onFocus={() => setText(saved)} onChange={(e) => { const v = e.target.value.replace(/[^\d.]/g, ''); if (isTypable(v)) setText(v); }} onBlur={commit} onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()} />
    </label>
  );
}
