import { fromWarsaw, toWarsaw } from '../catalog/product-release';
import type { Figure } from './promo-figures';

/** Decorative pattern of an occasion's graphic. */
export type Motif = 'stripes' | 'grid' | 'numerals' | 'snow' | 'hearts' | 'petals' | 'eggs' | 'sun' | 'lines' | 'confetti' | 'moon' | 'bolt' | 'rings';

export interface ArtStyle {
  bg: string;
  ink: string;
  accent: string;
  /** Second motif colour (confetti, grid). */
  accent2?: string;
  motif: Motif;
  /** The occasion's illustration (Santa, a heart, grandparents…); absent for a plain promotion. */
  figure?: Figure;
  /** Text in the graphic's eyebrow (short, upper case). */
  label: string;
}

/** Window of one occurrence, in Polish local time ("YYYY-MM-DD", "HH:mm"). */
export interface OccasionWindow { startDate: string; startTime: string; endDate: string; endTime: string; }

export interface Occasion {
  /** Stored with the promotion (the backend accepts exactly these keys). */
  key: string;
  name: string;
  /** One line on why shops run it. */
  pitch: string;
  /** Typical discount in Polish shops (a hint, never applied on its own). */
  percent: number;
  art: ArtStyle;
  /** The occurrence in a given year; absent for occasions without a fixed date (weekend sale, flash sale…). */
  window?: (year: number) => OccasionWindow;
  /** For occasions without a date: a window relative to now (the next weekend, the next 24 hours). */
  relative?: (now: number) => OccasionWindow | null;
}

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (y: number, m: number, d: number) => {
  const t = new Date(Date.UTC(y, m - 1, d, 12));
  return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`;
};
const day = (y: number, m: number, d: number, endY = y, endM = m, endD = d): OccasionWindow =>
  ({ startDate: ymd(y, m, d), startTime: '00:00', endDate: ymd(endY, endM, endD), endTime: '23:59' });

/** Day of November of Black Friday: the day after the fourth Thursday. */
export function blackFriday(year: number): number {
  const first = new Date(Date.UTC(year, 10, 1)).getUTCDay();
  const thursday = 1 + ((4 - first + 7) % 7);
  return thursday + 21 + 1;
}

/** Easter Sunday (Gregorian), as [month, day]. */
export function easter(year: number): [number, number] {
  const a = year % 19, b = Math.floor(year / 100), c = year % 100, d = Math.floor(b / 4), e = b % 4;
  const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  return [month, ((h + l - 7 * m + 114) % 31) + 1];
}

/** Popular promotion occasions in Polish e-commerce, in calendar order, then those that fit any time of year. */
export const OCCASIONS: Occasion[] = [
  { key: 'winter_sale', name: 'Zimowa wyprzedaż', pitch: 'Po świętach klienci szukają okazji — czas wyprzedać sezon.', percent: 30,
    art: { bg: '#e9f1f7', ink: '#10304a', accent: '#2f7fbf', motif: 'snow', label: 'ZIMOWA WYPRZEDAŻ', figure: 'snowman' },
    window: (y) => day(y, 1, 7, y, 1, 31) },
  { key: 'grandparents', name: 'Dzień Babci i Dziadka', pitch: '21 i 22 stycznia — prezenty kupowane w ostatniej chwili.', percent: 15,
    art: { bg: '#f6eee3', ink: '#4a2c1d', accent: '#c8643b', motif: 'rings', label: 'DZIEŃ BABCI I DZIADKA', figure: 'grandparents' },
    window: (y) => day(y, 1, 14, y, 1, 22) },
  { key: 'valentines', name: 'Walentynki', pitch: 'Tydzień przed 14 lutego to szczyt zakupów prezentowych.', percent: 15,
    art: { bg: '#fbe3e6', ink: '#7d1029', accent: '#e0244d', motif: 'hearts', label: 'WALENTYNKI', figure: 'heart' },
    window: (y) => day(y, 2, 7, y, 2, 14) },
  { key: 'womens_day', name: 'Dzień Kobiet', pitch: 'Kwiaty to nie wszystko — 8 marca kupuje się też prezenty.', percent: 15,
    art: { bg: '#f3e9f6', ink: '#46195a', accent: '#c4458a', motif: 'petals', label: 'DZIEŃ KOBIET', figure: 'tulips' },
    window: (y) => day(y, 3, 1, y, 3, 8) },
  { key: 'spring', name: 'Wiosenna promocja', pitch: 'Pierwszy dzień wiosny — nowy sezon, nowe zakupy.', percent: 20,
    art: { bg: '#eef5e6', ink: '#1d4527', accent: '#5fa33f', motif: 'petals', label: 'WIOSNA', figure: 'sprout' },
    window: (y) => day(y, 3, 20, y, 3, 31) },
  { key: 'easter', name: 'Wielkanoc', pitch: 'Ostatnie dziesięć dni przed świętami.', percent: 15,
    art: { bg: '#fbf5d9', ink: '#47531a', accent: '#e9a21f', accent2: '#7fb3d5', motif: 'eggs', label: 'WIELKANOC', figure: 'easter' },
    window: (y) => {
      const [m, d] = easter(y);
      const start = new Date(Date.UTC(y, m - 1, d - 10, 12)), end = new Date(Date.UTC(y, m - 1, d - 1, 12));
      return day(y, start.getUTCMonth() + 1, start.getUTCDate(), y, end.getUTCMonth() + 1, end.getUTCDate());
    } },
  { key: 'majowka', name: 'Majówka', pitch: 'Długi weekend — dużo wolnego czasu na zakupy.', percent: 15,
    art: { bg: '#e6f3ef', ink: '#0f4744', accent: '#ef5a2a', motif: 'sun', label: 'MAJÓWKA', figure: 'grill' },
    window: (y) => day(y, 4, 28, y, 5, 3) },
  { key: 'mothers_day', name: 'Dzień Matki', pitch: '26 maja — jeden z najmocniejszych dni prezentowych w roku.', percent: 15,
    art: { bg: '#fde8e3', ink: '#682626', accent: '#e06262', motif: 'petals', label: 'DZIEŃ MATKI', figure: 'roses' },
    window: (y) => day(y, 5, 19, y, 5, 26) },
  { key: 'childrens_day', name: 'Dzień Dziecka', pitch: '1 czerwca — zabawki, ubranka i wszystko dla najmłodszych.', percent: 20,
    art: { bg: '#fff6dc', ink: '#24246a', accent: '#f25c54', accent2: '#3fb6a8', motif: 'confetti', label: 'DZIEŃ DZIECKA', figure: 'balloons' },
    window: (y) => day(y, 5, 25, y, 6, 1) },
  { key: 'fathers_day', name: 'Dzień Ojca', pitch: '23 czerwca — prezenty dla taty.', percent: 15,
    art: { bg: '#e8edf4', ink: '#182841', accent: '#3a6ca3', motif: 'rings', label: 'DZIEŃ OJCA', figure: 'shirt' },
    window: (y) => day(y, 6, 16, y, 6, 23) },
  { key: 'summer_sale', name: 'Letnia wyprzedaż', pitch: 'Lipiec to czas wyprzedaży kolekcji wiosna–lato.', percent: 30,
    art: { bg: '#ffe8c4', ink: '#6e2a0c', accent: '#ff6a2b', motif: 'sun', label: 'LETNIA WYPRZEDAŻ', figure: 'beach' },
    window: (y) => day(y, 7, 1, y, 7, 31) },
  { key: 'back_to_school', name: 'Powrót do szkoły', pitch: 'Wyprawka, plecaki, ubrania — druga połowa sierpnia.', percent: 15,
    art: { bg: '#fbfaf3', ink: '#1b3253', accent: '#e23a46', motif: 'lines', label: 'POWRÓT DO SZKOŁY', figure: 'backpack' },
    window: (y) => day(y, 8, 18, y, 9, 7) },
  { key: 'boys_day', name: 'Dzień Chłopaka', pitch: '30 września — prezenty dla niego.', percent: 15,
    art: { bg: '#e7eefc', ink: '#13203b', accent: '#f6a313', motif: 'rings', label: 'DZIEŃ CHŁOPAKA', figure: 'gamepad' },
    window: (y) => day(y, 9, 23, y, 9, 30) },
  { key: 'halloween', name: 'Halloween', pitch: 'Ostatni tydzień października.', percent: 20,
    art: { bg: '#1b1024', ink: '#fff4e8', accent: '#ff7a1a', motif: 'moon', label: 'HALLOWEEN', figure: 'pumpkin' },
    window: (y) => day(y, 10, 24, y, 10, 31) },
  { key: 'singles_day', name: 'Dzień Singla 11.11', pitch: 'Największy dzień zakupów online na świecie — także w Polsce.', percent: 11,
    art: { bg: '#e3262f', ink: '#ffffff', accent: '#ffd9db', motif: 'numerals', label: '11.11 DZIEŃ SINGLA', figure: 'single_bag' },
    window: (y) => day(y, 11, 11) },
  { key: 'black_week', name: 'Black Week', pitch: 'Od poniedziałku przed Black Friday do Cyber Monday — najważniejszy tydzień w roku.', percent: 20,
    art: { bg: '#0c0c0d', ink: '#ffffff', accent: '#ffd400', motif: 'stripes', label: 'BLACK WEEK', figure: 'bags' },
    window: (y) => { const bf = blackFriday(y); return day(y, 11, bf - 4, y, 11, bf + 3); } },
  { key: 'black_friday', name: 'Black Friday', pitch: 'Jeden dzień, największe rabaty roku.', percent: 25,
    art: { bg: '#0c0c0d', ink: '#ffffff', accent: '#ff3b30', motif: 'stripes', label: 'BLACK FRIDAY', figure: 'tag' },
    window: (y) => { const bf = blackFriday(y); return day(y, 11, bf); } },
  { key: 'cyber_monday', name: 'Cyber Monday', pitch: 'Poniedziałek po Black Friday — zakupy tylko online.', percent: 20,
    art: { bg: '#0f1140', ink: '#ffffff', accent: '#3ee6ff', accent2: '#ff4fd8', motif: 'grid', label: 'CYBER MONDAY', figure: 'laptop' },
    window: (y) => { const bf = blackFriday(y); return day(y, 11, bf + 3); } },
  { key: 'mikolajki', name: 'Mikołajki', pitch: '6 grudnia — małe prezenty i pierwsze świąteczne zakupy.', percent: 15,
    art: { bg: '#fbefe4', ink: '#7a1420', accent: '#d62b38', motif: 'snow', label: 'MIKOŁAJKI', figure: 'santa' },
    window: (y) => day(y, 12, 1, y, 12, 6) },
  { key: 'christmas', name: 'Prezenty na Święta', pitch: 'Do ostatniego dnia, w którym kurier zdąży przed Wigilią.', percent: 15,
    art: { bg: '#0f3b2c', ink: '#fff8ea', accent: '#e8c36a', motif: 'snow', label: 'ŚWIĘTA', figure: 'tree' },
    window: (y) => day(y, 12, 7, y, 12, 20) },
  { key: 'after_christmas', name: 'Wyprzedaż poświąteczna', pitch: 'Od 27 grudnia — klienci wydają pieniądze z prezentów.', percent: 30,
    art: { bg: '#14213d', ink: '#ffffff', accent: '#9fd3ff', motif: 'snow', label: 'WYPRZEDAŻ', figure: 'gifts' },
    window: (y) => day(y, 12, 27, y + 1, 1, 6) },
  // Any time of year
  { key: 'weekend', name: 'Weekend zniżek', pitch: 'Od piątku wieczorem do końca niedzieli.', percent: 15,
    art: { bg: '#1d1d1f', ink: '#ffffff', accent: '#ff5a36', motif: 'rings', label: 'WEEKEND ZNIŻEK', figure: 'calendar' },
    relative: (now) => {
      const today = toWarsaw(new Date(now));
      const [y, m, d] = today.date.split('-').map(Number);
      const wd = new Date(Date.UTC(y, m - 1, d, 12)).getUTCDay();
      // This weekend while it lasts (from Friday 18:00 it is already running), otherwise the coming one
      const toFriday = wd === 6 ? -1 : wd === 0 ? -2 : 5 - wd;
      const fri = new Date(Date.UTC(y, m - 1, d + toFriday, 12)), sun = new Date(Date.UTC(y, m - 1, d + toFriday + 2, 12));
      return { startDate: ymd(fri.getUTCFullYear(), fri.getUTCMonth() + 1, fri.getUTCDate()), startTime: '18:00',
        endDate: ymd(sun.getUTCFullYear(), sun.getUTCMonth() + 1, sun.getUTCDate()), endTime: '23:59' };
    } },
  { key: 'flash', name: 'Flash sale 24 h', pitch: 'Krótka, mocna obniżka — działa dzięki presji czasu.', percent: 25,
    art: { bg: '#ffdf2e', ink: '#111111', accent: '#111111', motif: 'bolt', label: 'FLASH SALE · 24 H', figure: 'stopwatch' },
    relative: (now) => {
      // From now for 24 hours
      const s = toWarsaw(new Date(now)), e = toWarsaw(new Date(now + 24 * 3_600_000));
      return { startDate: s.date, startTime: s.time, endDate: e.date, endTime: e.time };
    } },
  { key: 'birthday', name: 'Urodziny sklepu', pitch: 'Rocznica sklepu to dobry powód, by podziękować klientom.', percent: 20,
    art: { bg: '#2b1a66', ink: '#ffffff', accent: '#ffb703', accent2: '#ff6fae', motif: 'confetti', label: 'URODZINY SKLEPU', figure: 'cake' } },
  { key: 'sale', name: 'Wyprzedaż', pitch: 'Koniec kolekcji, nadmiar towaru, porządki w magazynie.', percent: 30,
    art: { bg: '#e11d2e', ink: '#ffffff', accent: '#ffffff', motif: 'rings', label: 'WYPRZEDAŻ', figure: 'cart' } },
];

/** Graphic style of a promotion without an occasion: quiet and neutral. */
export const PLAIN_ART: ArtStyle = { bg: '#f1f1ee', ink: '#18181b', accent: '#18181b', motif: 'rings', label: 'PROMOCJA' };

export function occasion(key: string | null | undefined): Occasion | undefined {
  return key ? OCCASIONS.find((o) => o.key === key) : undefined;
}

export interface Upcoming { occasion: Occasion; window: OccasionWindow; startsAt: number; endsAt: number; }

/** The next occurrence of a dated occasion that has not ended yet (this year or the next). */
export function nextWindow(o: Occasion, now = Date.now()): Upcoming | null {
  const year = Number(toWarsaw(new Date(now)).date.slice(0, 4));
  if (o.relative) {
    const w = o.relative(now);
    return w ? at(o, w) : null;
  }
  if (!o.window) return null;
  for (const y of [year - 1, year, year + 1]) {
    const u = at(o, o.window(y));
    if (u.endsAt > now) return u;
  }
  return null;
}

function at(o: Occasion, w: OccasionWindow): Upcoming {
  return { occasion: o, window: w, startsAt: fromWarsaw(w.startDate, w.startTime)?.getTime() ?? 0, endsAt: fromWarsaw(w.endDate, w.endTime)?.getTime() ?? 0 };
}

/** Dated occasions by their next occurrence (running ones first). */
export function upcoming(now = Date.now()): Upcoming[] {
  return OCCASIONS.filter((o) => o.window).map((o) => nextWindow(o, now)).filter((u): u is Upcoming => !!u)
    .sort((a, b) => a.startsAt - b.startsAt);
}

const DM = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'short' });
const SHORT = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'numeric' });

/** "24 lis – 1 gru" (one day: "11 lis"). */
export function windowLabel(startsAt: number, endsAt: number): string {
  const a = DM.format(new Date(startsAt)), b = DM.format(new Date(endsAt));
  return a === b ? a : `${a} – ${b}`;
}

/** "24.11 – 1.12" for the graphic. */
export function artDates(startsAt: number, endsAt: number): string {
  const f = (t: number) => SHORT.format(new Date(t)).replace(/\.$/, '');
  const a = f(startsAt), b = f(endsAt);
  return a === b ? a : `${a} – ${b}`;
}
