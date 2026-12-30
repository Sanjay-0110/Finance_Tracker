import { useRef, useState, type FormEvent } from 'react';
import { db, save } from '../db';
import { nicknameProblem } from '../lib/accounts';
import { colours, looks, type Colour } from '../lib/looks';
import type { Account } from '../lib/types';
import { CardFace, cardPaint } from './Card';
import { useData } from './data';
import { Choice, Dialog, useActions } from './shared';

/** Shrinks and crops a picture to the shape of a card, so it stays small on the device. */
async function cropToCard(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const [w, h] = [905, 540];
    const scale = Math.max(w / img.naturalWidth, h / img.naturalHeight);
    const canvas = Object.assign(document.createElement('canvas'), { width: w, height: h });
    const [dw, dh] = [img.naturalWidth * scale, img.naturalHeight * scale];
    canvas.getContext('2d')!.drawImage(img, (w - dw) / 2, (h - dh) / 2, dw, dh);
    return canvas.toDataURL('image/jpeg', 0.82);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function LookDialog({ account, colour: now, picture: old, onClose }: { account: Account; colour: Colour; picture?: string; onClose: () => void }) {
  const { accounts } = useData();
  const { toast } = useActions();
  const [name, setName] = useState(account.name);
  const [colour, setColour] = useState(now);
  const [front, setFront] = useState<'pattern' | 'picture'>(old ? 'picture' : 'pattern');
  const [picture, setPicture] = useState(old);
  const [problem, setProblem] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  const look = looks[colour];

  const choose = async (f?: File) => {
    if (!f) return;
    setProblem('');
    try {
      setPicture(await cropToCard(f));
    } catch {
      setProblem('That picture could not be opened. Try a JPG or PNG.');
    }
    if (file.current) file.current.value = '';
  };
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const wrong = nicknameProblem(name, accounts, account.id);
    if (wrong) return setProblem(wrong);
    if (front === 'picture' && !picture) return setProblem('Choose a picture first, or go back to the pattern.');
    setBusy(true);
    try {
      if (front === 'picture') await db.pictures.put({ id: account.id, src: picture! });
      else await db.pictures.delete(account.id);
      if (name.trim() !== account.name) await save('accounts', { ...account, name: name.trim() });
      if (colour !== now) await save('cardLooks', { id: account.id, colour });
      toast('Card look saved');
      onClose();
    } catch (err) {
      console.error(err);
      setBusy(false);
      setProblem('This could not be saved. Your device may be out of space.');
    }
  };

  return (
    <Dialog label="Card look" onClose={onClose} className="h-dvh w-full md:h-fit md:max-h-[96dvh] md:w-[440px] md:rounded-[34px]">
      <form onSubmit={(e) => void submit(e)} noValidate className="flex min-h-full flex-col gap-4 px-3.5 pt-[max(16px,env(safe-area-inset-top))] pb-[max(16px,env(safe-area-inset-bottom))]" style={{ background: `linear-gradient(120deg, ${look.ground} 35%, ${look.band})` }}>
        <div className="flex items-center justify-between pl-2">
          <h2 className="text-[27px]">Card look</h2>
          <button type="button" aria-label="Close" onClick={onClose} className="grid size-11 place-items-center rounded-full border border-white/30 bg-black/30">
            <svg aria-hidden="true" width="18" height="18" viewBox="0 0 22 22" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round"><path d="M4 4l14 14M18 4L4 18" /></svg>
          </button>
        </div>
        <div className="card-face relative! w-full flex-none" style={{ background: cardPaint(look) }}>
          <CardFace account={account} name={name.trim() || 'Nickname'} picture={front === 'picture' ? picture : undefined} />
        </div>
        <div className="flex flex-col gap-3.5 rounded-[26px] border border-white/25 bg-black/35 p-[18px]">
          <label className="flex flex-col gap-0.5 text-[15px]">Nickname<input className="field bg-black/30! text-[17px]" value={name} maxLength={40} onChange={(e) => { setName(e.target.value); setProblem(''); }} /></label>
          <div role="group" aria-label="Colour">
            <p aria-hidden="true" className="mb-1.5 font-medium">Colour</p>
            <div className="grid grid-cols-4 gap-x-2.5 gap-y-2">
              {colours.map((c) => (
                <button key={c} type="button" aria-pressed={c === colour} data-first={c === colour || undefined} onClick={() => setColour(c)} className="flex flex-col items-center gap-0.5 rounded-2xl text-[15px]">
                  <span aria-hidden="true" className={`h-11 w-full rounded-2xl ${c === colour ? 'border-[3px] border-white' : 'border border-white/40'}`} style={{ background: cardPaint(looks[c]) }} />{looks[c].name}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p aria-hidden="true" className="mb-1.5 font-medium">Front of the card</p>
            <Choice label="Front of the card" value={front} onChange={(f) => { setFront(f); setProblem(''); }} options={[{ id: 'pattern', label: 'Pattern' }, { id: 'picture', label: 'Your picture' }]} />
            {front === 'picture' && <button type="button" className="btn mt-2.5 w-full bg-black/30!" onClick={() => file.current!.click()}>{picture ? 'Choose another picture' : 'Choose a picture'}</button>}
            <input ref={file} type="file" accept="image/*" hidden onChange={(e) => void choose(e.target.files?.[0])} />
            <p className="mt-2 text-[15px]">{front === 'picture' ? 'Do not use a photo of your real card, because it shows your card number. The picture stays on this device only.' : 'The colour also changes this page when you pick the card.'}</p>
          </div>
        </div>
        {problem && <p role="alert" className="px-2 font-medium text-alert">{problem}</p>}
        <button type="submit" disabled={busy} className="btn-main mt-auto min-h-[54px] flex-none text-[19px]">Save look</button>
      </form>
    </Dialog>
  );
}
