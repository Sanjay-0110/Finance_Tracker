import { useCallback, useEffect, useMemo, useState, useSyncExternalStore, type ReactNode } from 'react';
import { Analytics } from './pages/Analytics';
import { Budgets } from './pages/Budgets';
import { Entries } from './pages/Entries';
import { Lent } from './pages/Lent';
import { Overview } from './pages/Overview';
import { Settings } from './pages/Settings';
import { startSync } from './sync/controller';
import { Backdrop } from './ui/Backdrop';
import { DataProvider } from './ui/data';
import { EntryForm } from './ui/EntryForm';
import { settingsIcon } from './ui/icons';
import { ActionsCtx, SyncStatus, type FormTarget } from './ui/shared';

const pages: Record<string, { name: string; page: () => ReactNode; icon: ReactNode }> = {
  overview: { name: 'Overview', page: Overview, icon: <path d="M3 10.5L11 4l8 6.5V19H3z" /> },
  entries: { name: 'Entries', page: Entries, icon: <path d="M4 6h14M4 11h14M4 16h9" /> },
  analytics: { name: 'Analytics', page: Analytics, icon: <path d="M4 18v-7M11 18V4M18 18v-4" /> },
  lent: { name: 'Lent', page: Lent, icon: null },
  budgets: { name: 'Budgets', page: Budgets, icon: <path d="M11 3a8 8 0 1 0 8 8h-8zM14.5 3.8a8 8 0 0 1 3.7 3.7" /> },
  settings: { name: 'Settings', page: Settings, icon: settingsIcon },
};
const readRoute = () => {
  const r = location.hash.replace(/^#\/?/, '');
  return r in pages ? r : 'overview';
};
const watchRoute = (fn: () => void) => {
  addEventListener('hashchange', fn);
  return () => removeEventListener('hashchange', fn);
};

export function App() {
  const route = useSyncExternalStore(watchRoute, readRoute);
  const [form, setForm] = useState<{ target: FormTarget; key: number } | null>(null);
  const [toast, setToast] = useState<{ text: string; undo?: () => void; key: number } | null>(null);
  useEffect(startSync, []);
  useEffect(() => {
    document.title = `${pages[route].name}, Finance tracker`;
    scrollTo(0, 0);
  }, [route]);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), toast.undo ? 8000 : 3500);
    return () => clearTimeout(t);
  }, [toast]);
  const openForm = useCallback((target: FormTarget = {}) => setForm({ target, key: Date.now() }), []);
  const actions = useMemo(() => ({ openForm, toast: (text: string, undo?: () => void) => setToast({ text, undo, key: Date.now() }) }), [openForm]);
  const Page = pages[route].page;

  const phoneLink = (id: string) => (
    <a key={id} href={`#/${id}`} aria-current={id === route ? 'page' : undefined} className={`flex min-h-[52px] flex-1 flex-col items-center justify-center gap-px rounded-full text-sm font-medium no-underline ${id === route ? 'bg-white/20' : ''}`}>
      <svg aria-hidden="true" width="22" height="22" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">{pages[id].icon}</svg>{pages[id].name}
    </a>
  );

  return (
    <DataProvider>
      <ActionsCtx.Provider value={actions}>
        <Backdrop />
        <div className="mx-auto flex max-w-[1400px] flex-col gap-4 px-3.5 pt-[max(18px,env(safe-area-inset-top))] pb-[calc(104px+env(safe-area-inset-bottom))] md:gap-6 md:px-7 md:pt-7 md:pb-12 md:text-lg">
          <header className="glass flex flex-wrap items-center gap-x-5 gap-y-2 rounded-[34px] py-2 pr-2.5 pl-7 max-md:hidden">
            <div className="text-[21px] font-bold">Finance tracker</div>
            <nav aria-label="Sections" className="flex gap-0.5">
              {Object.entries(pages).map(([id, p]) => <a key={id} href={`#/${id}`} aria-current={id === route ? 'page' : undefined} className={`flex min-h-11 items-center rounded-full px-4 font-medium no-underline ${id === route ? 'bg-white/20' : ''}`}>{p.name}</a>)}
            </nav>
            <div className="ml-auto flex items-center gap-5">
              <SyncStatus />
              <button type="button" className="btn-main" onClick={() => openForm()}>Add entry</button>
            </div>
          </header>
          <main className="flex min-w-0 flex-col gap-4 md:gap-6"><Page /></main>
        </div>
        <nav aria-label="Sections" className="glass fixed inset-x-3.5 bottom-[max(14px,env(safe-area-inset-bottom))] z-10 flex items-center gap-0.5 rounded-full p-[5px] md:hidden">
          {phoneLink('overview')}{phoneLink('entries')}
          <button type="button" aria-label="Add entry" onClick={() => openForm()} className="grid size-[54px] flex-none place-items-center rounded-full bg-white text-deep">
            <svg aria-hidden="true" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round"><path d="M12 4v16M4 12h16" /></svg>
          </button>
          {phoneLink('analytics')}{phoneLink('budgets')}
        </nav>
        {form && <EntryForm key={form.key} target={form.target} onClose={() => setForm(null)} />}
        <div role="status" className="pointer-events-none fixed inset-x-3.5 bottom-[96px] z-20 flex justify-center md:bottom-8">
          {toast && (
            <div key={toast.key} className="pointer-events-auto flex items-center gap-4 rounded-full bg-white py-1.5 pr-4 pl-5 font-medium text-deep shadow-2xl">
              <span className="py-2">{toast.text}</span>
              {toast.undo && <button type="button" className="min-h-10 px-2 font-bold underline" onClick={() => { toast.undo!(); setToast(null); }}>Undo</button>}
            </div>
          )}
        </div>
      </ActionsCtx.Provider>
    </DataProvider>
  );
}
