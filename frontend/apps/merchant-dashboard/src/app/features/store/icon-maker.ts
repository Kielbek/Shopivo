import {
  Baby01Icon, Bone01Icon, Book02Icon, Bread01Icon, Camera01Icon, Car01Icon, Coffee01Icon, ComputerIcon, CrownIcon,
  Diamond01Icon, Dumbbell01Icon, FavouriteIcon, FlowerIcon, GameController01Icon, GiftIcon, GlassesIcon, HangerIcon,
  HealthIcon, Home03Icon, Leaf01Icon, MusicNote01Icon, NecklaceIcon, PaintBoardIcon, Pen01Icon, PerfumeIcon, PizzaIcon,
  Plant01Icon, RunningShoesIcon, Scissor01Icon, Shirt01Icon, ShoppingBag01Icon, ShoppingBasket03Icon, SmartPhone01Icon,
  Sofa01Icon, SparklesIcon, StarIcon, Store01Icon, Sun01Icon, Tag01Icon, ToyTrainIcon, Wrench01Icon, ZapIcon,
} from '@hugeicons/core-free-icons';
import type { StoreIndustry } from '@shopivo/shared-models';
import type { Font } from 'opentype.js';

/**
 * Simple store-icon generator: a letter or two (or a ready symbol) on a coloured shape, as a self-contained SVG.
 * Letters are turned into outlines (paths) with the font's own shapes, so the icon looks the same everywhere and needs
 * no font. The result goes through the same save path as pasted SVG code (cleaned on the server, PNG added).
 */

export type IconShape = 'rounded' | 'circle' | 'square';
export type IconFont = 'sans' | 'serif' | 'round';

export interface IconSpec {
  kind: 'text' | 'symbol';
  /** 1–2 characters (letters/digits/&). */
  text: string;
  /** Id from ICON_SYMBOLS. */
  symbol: string;
  shape: IconShape;
  /** Background colour (#rrggbb). */
  bg: string;
  /** Second background colour: a diagonal gradient when set. */
  bg2: string | null;
  /** Colour of the letter/symbol; null = white or near-black, whichever reads better on the background. */
  fg: string | null;
  font: IconFont;
}

type Glyph = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

export const ICON_SYMBOLS: readonly { id: string; label: string; glyph: Glyph }[] = [
  { id: 'bag', label: 'Torba zakupowa', glyph: ShoppingBag01Icon },
  { id: 'basket', label: 'Koszyk', glyph: ShoppingBasket03Icon },
  { id: 'store', label: 'Sklep', glyph: Store01Icon },
  { id: 'tag', label: 'Metka', glyph: Tag01Icon },
  { id: 'shirt', label: 'Koszulka', glyph: Shirt01Icon },
  { id: 'hanger', label: 'Wieszak', glyph: HangerIcon },
  { id: 'shoe', label: 'But', glyph: RunningShoesIcon },
  { id: 'glasses', label: 'Okulary', glyph: GlassesIcon },
  { id: 'diamond', label: 'Diament', glyph: Diamond01Icon },
  { id: 'necklace', label: 'Naszyjnik', glyph: NecklaceIcon },
  { id: 'crown', label: 'Korona', glyph: CrownIcon },
  { id: 'sparkles', label: 'Błysk', glyph: SparklesIcon },
  { id: 'perfume', label: 'Perfumy', glyph: PerfumeIcon },
  { id: 'heart', label: 'Serce', glyph: FavouriteIcon },
  { id: 'star', label: 'Gwiazda', glyph: StarIcon },
  { id: 'flower', label: 'Kwiat', glyph: FlowerIcon },
  { id: 'leaf', label: 'Liść', glyph: Leaf01Icon },
  { id: 'plant', label: 'Roślina', glyph: Plant01Icon },
  { id: 'sun', label: 'Słońce', glyph: Sun01Icon },
  { id: 'coffee', label: 'Kawa', glyph: Coffee01Icon },
  { id: 'bread', label: 'Pieczywo', glyph: Bread01Icon },
  { id: 'pizza', label: 'Pizza', glyph: PizzaIcon },
  { id: 'gift', label: 'Prezent', glyph: GiftIcon },
  { id: 'home', label: 'Dom', glyph: Home03Icon },
  { id: 'sofa', label: 'Sofa', glyph: Sofa01Icon },
  { id: 'baby', label: 'Dziecko', glyph: Baby01Icon },
  { id: 'train', label: 'Zabawka', glyph: ToyTrainIcon },
  { id: 'bone', label: 'Kość', glyph: Bone01Icon },
  { id: 'dumbbell', label: 'Hantel', glyph: Dumbbell01Icon },
  { id: 'car', label: 'Samochód', glyph: Car01Icon },
  { id: 'wrench', label: 'Klucz', glyph: Wrench01Icon },
  { id: 'phone', label: 'Telefon', glyph: SmartPhone01Icon },
  { id: 'computer', label: 'Komputer', glyph: ComputerIcon },
  { id: 'camera', label: 'Aparat', glyph: Camera01Icon },
  { id: 'gamepad', label: 'Pad', glyph: GameController01Icon },
  { id: 'music', label: 'Nuta', glyph: MusicNote01Icon },
  { id: 'book', label: 'Książka', glyph: Book02Icon },
  { id: 'pen', label: 'Pióro', glyph: Pen01Icon },
  { id: 'paint', label: 'Paleta', glyph: PaintBoardIcon },
  { id: 'scissors', label: 'Nożyczki', glyph: Scissor01Icon },
  { id: 'health', label: 'Zdrowie', glyph: HealthIcon },
  { id: 'zap', label: 'Błyskawica', glyph: ZapIcon },
];

/** Ready background colours: each reads well with white or near-black letters. */
export const ICON_COLORS: readonly string[] = [
  '#111827', '#334155', '#2563eb', '#0ea5e9', '#0d9488', '#16a34a',
  '#f5efe6', '#ca8a04', '#ea580c', '#dc2626', '#db2777', '#7c3aed',
];

export const ICON_FONTS: readonly { id: IconFont; label: string; files: readonly [string, string] }[] = [
  { id: 'sans', label: 'Prosty', files: ['inter-latin-700-normal.woff', 'inter-latin-ext-700-normal.woff'] },
  { id: 'serif', label: 'Szeryfowy', files: ['dm-serif-display-latin-400-normal.woff', 'dm-serif-display-latin-ext-400-normal.woff'] },
  { id: 'round', label: 'Zaokrąglony', files: ['nunito-latin-800-normal.woff', 'nunito-latin-ext-800-normal.woff'] },
];

export const ICON_SHAPES: readonly { id: IconShape; label: string }[] = [
  { id: 'rounded', label: 'Zaokrąglony kwadrat' },
  { id: 'circle', label: 'Koło' },
  { id: 'square', label: 'Kwadrat' },
];

/** Symbol and colour that suit each industry (used for the ready proposals). */
const BY_INDUSTRY: Partial<Record<StoreIndustry, readonly [string, string]>> = {
  FASHION: ['hanger', '#db2777'], FOOTWEAR: ['shoe', '#ea580c'], ELECTRONICS: ['phone', '#2563eb'],
  COMPUTERS: ['computer', '#334155'], FURNITURE: ['sofa', '#ca8a04'], HOME: ['home', '#0d9488'],
  GARDEN: ['flower', '#16a34a'], COSMETICS: ['sparkles', '#db2777'], PERFUMES: ['perfume', '#7c3aed'],
  JEWELLER: ['diamond', '#111827'], JEWELRY: ['necklace', '#ca8a04'], SPORTS: ['dumbbell', '#dc2626'],
  AUTOMOTIVE: ['car', '#111827'], PETS: ['bone', '#ea580c'], TOYS: ['train', '#0ea5e9'], KIDS: ['baby', '#0ea5e9'],
  GROCERY: ['basket', '#16a34a'], FOOD: ['coffee', '#ca8a04'], HOUSEHOLD: ['home', '#0d9488'],
  BUILDING: ['wrench', '#ca8a04'], TOOLS: ['wrench', '#334155'], STATIONERY: ['pen', '#2563eb'],
  BOOKS: ['book', '#7c3aed'], MUSIC: ['music', '#111827'], GAMES: ['gamepad', '#7c3aed'], HOBBY: ['paint', '#ea580c'],
  HANDMADE: ['scissors', '#db2777'], GIFTS: ['gift', '#dc2626'], ACCESSORIES: ['glasses', '#334155'],
  MEDICAL: ['health', '#0d9488'], ECO: ['leaf', '#16a34a'], DIGITAL: ['zap', '#7c3aed'], OFFICE: ['pen', '#334155'],
  OUTDOOR: ['sun', '#16a34a'], GENERAL: ['bag', '#2563eb'],
};

export const DARK_INK = '#111827';
const SIZE = 512;
const HEX = /^#[0-9a-f]{6}$/i;

/** Keeps letters and digits (and &), at most two characters, upper case. */
export function cleanIconText(value: string): string {
  return Array.from(value.toLocaleUpperCase('pl')).filter((c) => /[\p{L}\p{N}&]/u.test(c)).slice(0, 2).join('');
}

/** First letters of the first two words of the store's name ("Bawiloo" → "B", "Dom i Ogród" → "DO"). */
export function initials(name: string): string {
  const words = name.split(/[\s\-_.,/]+/).map(cleanIconText).filter(Boolean).filter((w) => w !== '&');
  const ini = words.length >= 2 ? Array.from(words[0])[0] + Array.from(words[1])[0] : Array.from(words[0] ?? '')[0] ?? '';
  return ini || 'S';
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255;
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG contrast ratio of two #rrggbb colours (1–21). */
export function contrastRatio(a: string, b: string): number {
  const [l1, l2] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (l1 + 0.05) / (l2 + 0.05);
}

/** White or near-black, whichever is more readable on the background (both ends of a gradient). */
export function autoInk(bg: string, bg2: string | null = null): string {
  const bgs = [bg, bg2].filter((c): c is string => !!c && HEX.test(c));
  const worst = (ink: string) => Math.min(...bgs.map((c) => contrastRatio(ink, c)));
  return worst('#ffffff') >= worst(DARK_INK) ? '#ffffff' : DARK_INK;
}

/** The colour moved towards black by `amount` (0–1): the second stop of the ready gradients. */
export function shade(hex: string, amount: number): string {
  return '#' + [1, 3, 5].map((i) => Math.round(parseInt(hex.slice(i, i + 2), 16) * (1 - amount)).toString(16).padStart(2, '0')).join('');
}

/** Six ready icons for the store: its initials and the symbol/colour of its industry. */
export function suggestIcons(storeName: string, industry: StoreIndustry | null): IconSpec[] {
  const [symbol, color] = (industry && BY_INDUSTRY[industry]) || ['bag', '#2563eb'];
  const ini = initials(storeName);
  const first = Array.from(ini)[0];
  const base = { kind: 'text', text: ini, symbol, shape: 'rounded', bg: color, bg2: null, fg: null, font: 'sans' } as const;
  return [
    { ...base, bg: '#111827' },
    { ...base, shape: 'circle' },
    { ...base, text: first, bg2: shade(color, 0.35), font: 'round' },
    { ...base, kind: 'symbol' },
    { ...base, text: first, bg: '#f5efe6', font: 'serif' },
    { ...base, kind: 'symbol', shape: 'circle', bg: '#111827' },
  ];
}

export type IconFonts = Partial<Record<IconFont, readonly Font[]>>;

/** Loads the three fonts (Latin and Latin Extended for Polish letters); opentype.js is fetched only here. */
export async function loadIconFonts(): Promise<IconFonts> {
  const { parse } = await import('opentype.js');
  const load = async (file: string) => {
    const res = await fetch(new URL(`fonts/icon/${file}`, document.baseURI));
    if (!res.ok) throw new Error(`font ${file}`);
    return parse(await res.arrayBuffer());
  };
  const entries = await Promise.all(ICON_FONTS.map(async (f) => [f.id, await Promise.all(f.files.map(load))] as const));
  return Object.fromEntries(entries);
}

/**
 * Builds the icon as SVG (viewBox 0 0 512 512). Returns null when the letters cannot be drawn yet (fonts still loading)
 * or the font has no shape for a character.
 */
export function buildIconSvg(spec: IconSpec, fonts: IconFonts | null): string | null {
  const bg = HEX.test(spec.bg) ? spec.bg : '#111827';
  const bg2 = spec.bg2 && HEX.test(spec.bg2) ? spec.bg2 : null;
  const fg = spec.fg && HEX.test(spec.fg) ? spec.fg : autoInk(bg, bg2);
  const fill = bg2 ? 'url(#bg)' : bg;
  const defs = bg2
    ? `<defs><linearGradient id="bg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${bg}"/><stop offset="1" stop-color="${bg2}"/></linearGradient></defs>`
    : '';
  const shape = spec.shape === 'circle'
    ? `<circle cx="256" cy="256" r="256" fill="${fill}"/>`
    : `<rect width="${SIZE}" height="${SIZE}"${spec.shape === 'rounded' ? ' rx="112"' : ''} fill="${fill}"/>`;

  let mark: string | null;
  if (spec.kind === 'symbol') {
    const glyph = (ICON_SYMBOLS.find((s) => s.id === spec.symbol) ?? ICON_SYMBOLS[0]).glyph;
    // 24-unit icon scaled to ~300 px, centred
    const k = 12.5;
    const at = (SIZE - 24 * k) / 2;
    // a thin stroke of the same colour makes the outline icons bolder, so they still read at 16 px
    mark = `<g transform="translate(${at} ${at}) scale(${k})" fill="${fg}" stroke="${fg}" stroke-width="0.45" stroke-linejoin="round">`
      + glyph.map(([, p]) => `<path d="${p['d']}"${p['fillRule'] === 'evenodd' ? ' fill-rule="evenodd" clip-rule="evenodd"' : ''}/>`).join('')
      + '</g>';
  } else {
    const d = textPath(cleanIconText(spec.text) || 'S', fonts?.[spec.font] ?? null);
    mark = d ? `<path d="${d}" fill="${fg}"/>` : null;
  }
  if (!mark) return null;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${SIZE} ${SIZE}">${defs}${shape}${mark}</svg>`;
}

/** Outline of 1–2 characters, centred and scaled to fit the icon; the first font that has a character draws it. */
function textPath(text: string, fonts: readonly Font[] | null): string | null {
  if (!fonts?.length) return null;
  const chars = Array.from(text);
  const parts: { font: Font; ch: string }[] = [];
  for (const ch of chars) {
    const font = fonts.find((f) => f.charToGlyphIndex(ch) > 0);
    if (!font) return null;
    parts.push({ font, ch });
  }
  const draw = (size: number, x0: number, y0: number) => {
    let x = x0;
    let box = { x1: Infinity, y1: Infinity, x2: -Infinity, y2: -Infinity };
    let d = '';
    for (const { font, ch } of parts) {
      const glyph = font.charToGlyph(ch);
      const path = glyph.getPath(x, y0, size);
      const b = path.getBoundingBox();
      if (Number.isFinite(b.x1)) box = { x1: Math.min(box.x1, b.x1), y1: Math.min(box.y1, b.y1), x2: Math.max(box.x2, b.x2), y2: Math.max(box.y2, b.y2) };
      d += path.toPathData(1);
      x += ((glyph.advanceWidth ?? 0) * size) / font.unitsPerEm;
    }
    return { d, box };
  };
  const probe = draw(1000, 0, 0);
  const w = probe.box.x2 - probe.box.x1;
  const h = probe.box.y2 - probe.box.y1;
  if (!(w > 0 && h > 0)) return null;
  const [maxW, maxH] = chars.length > 1 ? [0.68 * SIZE, 0.42 * SIZE] : [0.56 * SIZE, 0.5 * SIZE];
  const k = Math.min(maxW / w, maxH / h);
  const x0 = SIZE / 2 - (probe.box.x1 + w / 2) * k;
  const y0 = SIZE / 2 - (probe.box.y1 + h / 2) * k;
  return draw(1000 * k, x0, y0).d || null;
}

export function svgDataUri(svg: string): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

/** A symbol alone (for the picker), drawn in the given colour. */
export function symbolSvg(id: string, color: string): string {
  const glyph = (ICON_SYMBOLS.find((s) => s.id === id) ?? ICON_SYMBOLS[0]).glyph;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="${color}">`
    + glyph.map(([, p]) => `<path d="${p['d']}"${p['fillRule'] === 'evenodd' ? ' fill-rule="evenodd"' : ''}/>`).join('') + '</svg>';
}
