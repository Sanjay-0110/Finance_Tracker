import type { Account, CardLook } from './types';

export interface Look {
  name: string;
  /** The card itself, from its light corner to its dark one. */
  from: string;
  to: string;
  /** The page behind it. */
  ground: string;
  dark: string;
  band: string;
  light: string;
  glow: string;
  /** Red, green and blue of the glass panels. */
  tint: string;
  soft: string;
  accent: string;
}

/** The starting colours in index.css match "home". */
export const home: Look = { name: 'Emerald and gold', from: '#0C8561', to: '#075440', ground: '#04140F', dark: '#06352A', band: '#0E9A70', light: '#35C298', glow: '#F2B233', tint: '6 30 24', soft: '#DDF1E9', accent: '#3FD3A2' };

export const looks = {
  sapphire: { name: 'Sapphire', from: '#2A62D8', to: '#112B70', ground: '#050B1C', dark: '#0B2156', band: '#1F57C8', light: '#6A9DF7', glow: '#58C4EE', tint: '7 15 40', soft: '#DCE7FB', accent: '#8AB4FF' },
  gold: { name: 'Gold', from: '#976509', to: '#573903', ground: '#140D03', dark: '#3E2A05', band: '#A66F0B', light: '#E3AD3F', glow: '#E8683A', tint: '32 20 5', soft: '#F7EBD0', accent: '#FFC94D' },
  ruby: { name: 'Ruby', from: '#AE3258', to: '#4F1029', ground: '#17050D', dark: '#4A0F26', band: '#9E2A50', light: '#DE6E91', glow: '#F09A58', tint: '38 8 20', soft: '#FAE0E8', accent: '#FF9DB8' },
  emerald: { ...home, name: 'Emerald', glow: '#7BE0A0' },
  violet: { name: 'Violet', from: '#7446C8', to: '#321A68', ground: '#0D0619', dark: '#2B1558', band: '#6B3DC2', light: '#A98AF0', glow: '#E07BC4', tint: '22 11 42', soft: '#EAE1FB', accent: '#C3A6FF' },
  copper: { name: 'Copper', from: '#B04E22', to: '#55200B', ground: '#160803', dark: '#4A1D0B', band: '#A84A1F', light: '#E98C5C', glow: '#F4C25A', tint: '36 14 6', soft: '#FBE5DA', accent: '#FFB48E' },
  graphite: { name: 'Graphite', from: '#59646E', to: '#23292F', ground: '#0A0C0E', dark: '#23292F', band: '#4B5661', light: '#98A5B2', glow: '#C9D3DC', tint: '16 20 24', soft: '#E4E9EE', accent: '#C5D0DB' },
} satisfies Record<string, Look>;
export type Colour = keyof typeof looks;
export const colours = Object.keys(looks) as Colour[];

const first: Record<string, Colour> = { uk: 'sapphire', india: 'gold', cash: 'ruby' };
const spare: Colour[] = ['violet', 'copper', 'emerald', 'graphite'];
/** The same number for the same account on every device. */
const pickFrom = (id: string, n: number) => [...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % n;

export function colourOf(account: Account, saved: CardLook[]): Colour {
  const own = saved.find((l) => l.id === account.id)?.colour;
  // A newer version of the app may know colours this one does not.
  if (own && Object.hasOwn(looks, own)) return own as Colour;
  return first[account.id] ?? spare[pickFrom(account.id, spare.length)];
}

const rings: Record<string, [number, number]> = { uk: [5, 0.16], india: [8, 0.12], cash: [12, 0.05] };
const others: [number, number][] = [[6, 0.14], [7, 0.1], [9, 0.09], [10, 0.07]];

/** Fine engraved rings, like the pattern on a banknote. */
export function pattern(id: string): string {
  const [petals, depth] = rings[id] ?? others[pickFrom(id, others.length)];
  let d = '';
  for (let ring = 0; ring < 9; ring++) {
    for (let i = 0; i <= 120; i++) {
      const a = (i / 120) * Math.PI * 2;
      const r = (34 + ring * 15) * (1 + depth * Math.sin(petals * a + ring * 0.35));
      d += `${i ? 'L' : 'M'}${(150 + r * Math.cos(a)).toFixed(1)} ${(150 + r * Math.sin(a)).toFixed(1)}`;
    }
  }
  return d;
}
