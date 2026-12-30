import { useLiveQuery } from 'dexie-react-hooks';
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { db, readSettings } from '../db';
import { loanLines, type LoanLine } from '../lib/loans';
import { today } from '../lib/periods';
import type { Account, Balance, Budget, CardLook, Category, Entry, Repeat, Settings } from '../lib/types';

interface Data {
  entries: Entry[];
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
  repeats: Repeat[];
  loans: LoanLine[];
  cardLooks: CardLook[];
  balances: Balance[];
  settings: Settings;
  today: string;
  /** Names still resolve after an account or category is removed. */
  accountName: (id: string) => string;
  categoryName: (id: string) => string;
}

const Ctx = createContext<Data | null>(null);
export const useData = () => useContext(Ctx)!;

export function DataProvider({ children }: { children: ReactNode }) {
  const [day, setDay] = useState(() => today());
  useEffect(() => {
    const check = () => setDay(today());
    const t = setInterval(check, 60_000);
    document.addEventListener('visibilitychange', check);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', check);
    };
  }, []);

  const raw = useLiveQuery(async () => {
    try {
      const [entries, accounts, categories, budgets, repeats, settings, loans, paybacks, cardLooks, balances] = await Promise.all([
        db.entries.toArray(), db.accounts.toArray(), db.categories.toArray(), db.budgets.toArray(), db.repeats.toArray(), db.settings.toArray(), db.loans.toArray(), db.paybacks.toArray(), db.cardLooks.toArray(), db.balances.toArray(),
      ]);
      return { entries, accounts, categories, budgets, repeats, settings, loans, paybacks, cardLooks, balances };
    } catch (e) {
      console.error(e);
      return 'failed' as const;
    }
  });

  const value = useMemo<Data | null>(() => {
    if (!raw || raw === 'failed') return null;
    const live = <T extends { deleted: boolean }>(xs: T[]) => xs.filter((x) => !x.deleted);
    const ordered = <T extends { order: number; name: string }>(xs: T[]) => xs.sort((a, b) => a.order - b.order || a.name.localeCompare(b.name));
    const acc = new Map(raw.accounts.map((a) => [a.id, a.name]));
    const cat = new Map(raw.categories.map((c) => [c.id, c.name]));
    return {
      entries: live(raw.entries).sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt || a.id.localeCompare(b.id)),
      accounts: ordered(live(raw.accounts)),
      categories: ordered(live(raw.categories)),
      budgets: live(raw.budgets),
      repeats: live(raw.repeats),
      loans: loanLines(live(raw.loans), live(raw.paybacks)),
      cardLooks: live(raw.cardLooks),
      balances: live(raw.balances),
      settings: readSettings(raw.settings),
      today: day,
      accountName: (id) => acc.get(id) ?? 'Unknown account',
      categoryName: (id) => cat.get(id) ?? 'Other',
    };
  }, [raw, day]);

  if (raw === 'failed') return <p role="alert" className="p-8">This browser is blocking storage, so the app cannot open. Private windows often do this. Try a normal window.</p>;
  if (!value) return null;
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}
