import { useMemo } from 'react';
import { pattern, type Look } from '../lib/looks';
import { symbol } from '../lib/money';
import type { Account } from '../lib/types';

/** What is drawn on a card. It never shows a number, only the nickname. */
export function CardFace({ account, name = account.name, side, picture }: { account: Account; name?: string; side?: string; picture?: string }) {
  const rings = useMemo(() => pattern(account.id), [account.id]);
  return (
    <>
      {picture
        ? <span aria-hidden="true" className="absolute inset-0 bg-cover bg-center" style={{ backgroundImage: `linear-gradient(rgb(0 0 0 / 0.5), rgb(0 0 0 / 0.12) 45%, rgb(0 0 0 / 0.5)), url("${picture}")` }} />
        : <svg aria-hidden="true" viewBox="0 0 300 300" fill="none" className="absolute -top-[10%] -right-[19%] w-[83%]"><path d={rings} stroke="#fff" strokeOpacity=".2" /></svg>}
      <span className="relative flex justify-between gap-3 text-[19px] leading-tight font-semibold"><span className="truncate">{name}</span>{side && <span className="whitespace-nowrap">{side}</span>}</span>
      <span aria-hidden="true" className={`relative ${account.debitCard ? '' : 'invisible'}`}>
        <svg width="42" height="32" viewBox="0 0 42 32" fill="none"><rect x=".75" y=".75" width="40.5" height="30.5" rx="6" fill="#EBD59A" stroke="#8C713A" strokeWidth="1.5" /><path d="M1 11h13v10H1M41 11H28v10h13M14 1v30M28 1v30" stroke="#8C713A" strokeWidth="1.5" /></svg>
      </span>
      <span className="relative flex items-end justify-between text-lg leading-tight font-medium"><span>{account.debitCard ? 'Debit card' : account.id === 'cash' ? 'Cash' : 'No card'}</span><span className="text-[44px] leading-[0.8] font-semibold">{symbol(account.currency)}</span></span>
    </>
  );
}

export const cardPaint = (l: Look) => `linear-gradient(140deg, ${l.from}, ${l.to})`;
