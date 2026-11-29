import { Promotion, PromotionScope, PromotionType } from '@shopivo/api-client';
import { formatMoney, plural } from '@shopivo/shared-ui';
import { fromWarsaw, timeLeft, toWarsaw } from '../catalog/product-release';
import { PLAIN_ART, artDates, occasion } from './occasions';
import { ArtInput } from './promo-art';

const ZONE = 'Europe/Warsaw';
const SHORT = new Intl.DateTimeFormat('pl-PL', { timeZone: ZONE, weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
const LONG = new Intl.DateTimeFormat('pl-PL', { timeZone: ZONE, weekday: 'long', day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });

/** "−20%" / "−30,00 zł" */
export function discountLabel(type: PromotionType, value: number): string {
  return type === 'PERCENT' ? `−${value}%` : `−${formatMoney(value)}`;
}

/** Price after the discount, as the server computes it (percent rounded to the grosz; an amount never makes it free). */
export function discounted(type: PromotionType, value: number, priceMinor: number): number {
  if (type === 'PERCENT') {
    const p = Math.round((priceMinor * (100 - value)) / 100);
    return p < priceMinor ? p : priceMinor;
  }
  return value < priceMinor ? priceMinor - value : priceMinor;
}

export function scopeLabel(p: Pick<Promotion, 'scope'> & { products: { id: string; name: string }[]; categories: { id: string; name: string }[] }): string {
  if (p.scope === 'ALL') return 'Cały sklep';
  if (p.scope === 'CATEGORIES') {
    const names = p.categories.map((c) => c.name);
    return names.length <= 2 ? `Kategorie: ${names.join(', ')}` : `${plural(names.length, 'kategoria', 'kategorie', 'kategorii')}: ${names.slice(0, 2).join(', ')}…`;
  }
  const names = p.products.map((c) => c.name);
  return names.length === 1 ? names[0] : plural(names.length, 'produkt', 'produkty', 'produktów');
}

export const SCOPE_TITLES: Record<PromotionScope, string> = { ALL: 'Cały sklep', CATEGORIES: 'Wybrane kategorie', PRODUCTS: 'Wybrane produkty' };

export function shortDate(iso: string | Date): string {
  return SHORT.format(new Date(iso));
}

export function longDate(iso: string | Date): string {
  return LONG.format(new Date(iso));
}

/** Where a promotion is in its window: share elapsed (0–1) and a human line ("kończy się za 2 dni"). */
export function progress(p: Pick<Promotion, 'startsAt' | 'endsAt' | 'status'>, now = Date.now()): { share: number; text: string } {
  const start = Date.parse(p.startsAt);
  const end = Date.parse(p.endsAt);
  if (p.status === 'SCHEDULED') return { share: 0, text: `zacznie się ${timeLeft(start - now)}` };
  if (p.status === 'ENDED') return { share: 1, text: `zakończona ${shortDate(p.endsAt)}` };
  const share = Math.min(1, Math.max(0, (now - start) / Math.max(1, end - start)));
  return { share, text: `kończy się ${timeLeft(end - now)}` };
}

/** "3 dni 4 godz." between two instants. */
export function duration(fromMs: number, toMs: number): string {
  const m = Math.max(0, Math.round((toMs - fromMs) / 60_000));
  const d = Math.floor(m / 1440), h = Math.floor((m % 1440) / 60), min = m % 60;
  const parts = [];
  if (d) parts.push(plural(d, 'dzień', 'dni', 'dni'));
  if (h) parts.push(`${h} godz.`);
  if (!d && min) parts.push(`${min} min`);
  return parts.join(' ') || '0 min';
}

/** End-time quick picks relative to the start (Polish local time). */
export function endPicks(startMs: number): { label: string; date: string; time: string }[] {
  const start = toWarsaw(new Date(startMs));
  const dayPlus = (n: number) => {
    const [y, m, d] = start.date.split('-').map(Number);
    const t = new Date(Date.UTC(y, m - 1, d + n, 12));
    return t.toISOString().slice(0, 10);
  };
  // Sunday of the start's week (or the next one when it starts on Sunday evening)
  const weekday = new Date(start.date + 'T12:00:00Z').getUTCDay();
  const toSunday = (7 - weekday) % 7;
  return [
    { label: 'Do końca dnia', date: start.date, time: '23:59' },
    { label: 'Do niedzieli', date: dayPlus(toSunday), time: '23:59' },
    { label: '3 dni', date: dayPlus(3), time: start.time },
    { label: 'Tydzień', date: dayPlus(7), time: start.time },
    { label: '2 tygodnie', date: dayPlus(14), time: start.time },
  ].filter((p) => (fromWarsaw(p.date, p.time)?.getTime() ?? 0) > startMs);
}

/** Common promotion names in Polish shops (one click fills the name). */
export const NAME_IDEAS = ['Black Friday', 'Black Week', 'Cyber Monday', 'Wyprzedaż', 'Weekend zniżek', 'Mikołajki', 'Last minute'];
export const PERCENT_PICKS = [10, 15, 20, 30, 50];

/** "−20%", or "−5% do −30%" when chosen products have different discounts. */
export function rangeLabel(type: PromotionType, min: number, max: number): string {
  return min === max ? discountLabel(type, max) : `${discountLabel(type, min)} do ${discountLabel(type, max)}`;
}

/** What the promotion's graphic shows: its occasion's style, the (largest) discount, dates and the store. */
export function artFor(p: { occasion?: string | null; type: PromotionType; valueMin: number; valueMax: number; startsAt: number; endsAt: number },
  store?: string): ArtInput {
  return {
    style: occasion(p.occasion)?.art ?? PLAIN_ART,
    discount: discountLabel(p.type, p.valueMax).replace(',00', ''),
    prefix: p.valueMin !== p.valueMax ? 'do' : undefined,
    dates: p.startsAt && p.endsAt ? artDates(p.startsAt, p.endsAt) : undefined,
    store,
  };
}
