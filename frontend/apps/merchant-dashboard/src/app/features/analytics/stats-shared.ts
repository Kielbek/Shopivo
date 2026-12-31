import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject } from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import { PeriodValue, refreshPeriod, todayPl } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

/** Tabs of the Statystyki section (only the reports that exist). */
@Component({
  selector: 'sv-stats-tabs',
  imports: [RouterLink, RouterLinkActive],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display: block; }
    nav { display: flex; gap: 4px; border-bottom: 1px solid var(--color-line); overflow-x: auto; scrollbar-width: none; }
    a { padding: 10px 12px; font-size: 13.5px; font-weight: 500; color: var(--color-ink-muted); white-space: nowrap; border-bottom: 2px solid transparent; margin-bottom: -1px; }
    a:hover { color: var(--color-ink); }
    a.is-active { color: var(--color-ink); border-bottom-color: var(--color-ink); font-weight: 600; }
    a:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; border-radius: 6px; }
  `],
  template: `
    <nav aria-label="Raporty">
      @for (t of tabs; track t.path) {
        <a [routerLink]="['/sklep', ctx.tenantId(), 'statystyki', t.path]" routerLinkActive="is-active" ariaCurrentWhenActive="page">{{ t.label }}</a>
      }
    </nav>
  `,
})
export class StatsTabs {
  protected readonly ctx = inject(StoreContext);

  constructor() {
    // On a phone the tab row scrolls sideways: keep the current report's tab in view.
    const host = inject(ElementRef<HTMLElement>);
    afterNextRender(() => setTimeout(() => {
      const nav = host.nativeElement.querySelector('nav') as HTMLElement | null;
      const active = nav?.querySelector('a.is-active') as HTMLElement | null;
      if (nav && active && nav.scrollWidth > nav.clientWidth) {
        nav.scrollLeft = active.offsetLeft - (nav.clientWidth - active.offsetWidth) / 2;
      }
    }));
  }
  protected readonly tabs = [
    { path: 'sprzedaz', label: 'Sprzedaż' },
    { path: 'produkty', label: 'Produkty' },
    { path: 'klienci', label: 'Klienci' },
    { path: 'marketing', label: 'Marketing' },
    { path: 'realizacja', label: 'Realizacja' },
    { path: 'ruch', label: 'Ruch i konwersja' },
  ];
}

/** Days of history in a plan without advanced analytics (matches the server). */
export const BASIC_HISTORY_DAYS = 62;

/** "+12%", "−5%", "nowe" — compared with the period before. */
export function change(now: number, before: number, known: boolean): { tone: 'up' | 'down' | 'flat'; text: string } | null {
  if (!known) return null;
  if (before === 0) return now === 0 ? null : { tone: 'up', text: 'nowe' };
  const pct = Math.round(((now - before) / before) * 100);
  return pct === 0 ? { tone: 'flat', text: '0%' } : { tone: pct > 0 ? 'up' : 'down', text: `${Math.abs(pct)}%` };
}

export const num = (n: number) => n.toLocaleString('pl-PL');

/** Percent with one decimal below 10% (conversion rates and small shares). */
export function rate(part: number, total: number): string {
  if (!total) return '—';
  const p = (part / total) * 100;
  return (p < 10 && p > 0 ? p.toLocaleString('pl-PL', { maximumFractionDigits: 1 }) : Math.round(p).toString()) + '%';
}

export function addDays(day: string, n: number): string {
  const d = new Date(day + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const PERIOD_KEY = 'sv-stats-period';

/** The period last chosen in Statystyki (shared by all reports; presets move with the calendar), or the last 30 days. */
export function savedStatsPeriod(zone: string): PeriodValue {
  const fallback = refreshPeriod({ from: '', to: '', compare: 'previous', preset: '30d' }, todayPl(new Date(), zone));
  try {
    const v = JSON.parse(localStorage.getItem(PERIOD_KEY) ?? 'null') as PeriodValue | null;
    if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v.from) || !/^\d{4}-\d{2}-\d{2}$/.test(v.to) || !['previous', 'year', 'none'].includes(v.compare)) return fallback;
    return refreshPeriod(v, todayPl(new Date(), zone));
  } catch {
    return fallback;
  }
}

export function saveStatsPeriod(v: PeriodValue): void {
  try { localStorage.setItem(PERIOD_KEY, JSON.stringify(v)); } catch { /* private mode */ }
}

/** Card, KPI, table and bar styles shared by the reports. */
export const STATS_STYLES = `
  :host { display: block; }
  .st-card { border-radius: var(--radius-card); box-shadow: var(--shadow-card); background: var(--color-card); min-width: 0; }
  .st-h { color: var(--color-ink); font-weight: 600; letter-spacing: -.01em; font-size: 14.5px; line-height: 1.35; display: flex; align-items: center; gap: 4px; }
  .st-kpis { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); border-bottom: 1px solid var(--color-line); }
  .st-kpi { min-width: 0; padding: 16px 18px; text-align: left; border-right: 1px solid var(--color-line); }
  .st-kpi:last-child { border-right: 0; }
  button.st-kpi:hover { background: var(--color-hover); }
  .st-kpi[aria-pressed="true"] { box-shadow: inset 0 -3px #2e59ae; background: var(--color-primary-soft); }
  @media (max-width: 899px) {
    .st-kpis { grid-template-columns: 1fr 1fr; }
    .st-kpi { border-right: 0; border-bottom: 1px solid var(--color-line); padding: 12px 16px; }
    .st-kpi:first-child { grid-column: span 2; }
  }
  .st-delta { display: inline-flex; align-items: center; gap: 2px; font-weight: 600; font-variant-numeric: tabular-nums; }
  .st-delta.up { color: var(--color-success-ink); } .st-delta.down { color: var(--color-danger-ink); } .st-delta.flat { color: var(--color-ink-muted); }
  .st-table { width: 100%; border-collapse: collapse; font-size: 13px; }
  .st-table th { text-align: right; font-weight: 500; font-size: 12px; color: var(--color-ink-muted); padding: 8px 12px; border-bottom: 1px solid var(--color-line); white-space: nowrap; }
  .st-table th:first-child, .st-table td:first-child { text-align: left; padding-left: 20px; }
  .st-table th:last-child, .st-table td:last-child { padding-right: 20px; }
  .st-table td { text-align: right; padding: 9px 12px; border-bottom: 1px solid var(--color-line); font-variant-numeric: tabular-nums; }
  .st-table tr:last-child td { border-bottom: 0; }
  .st-table .st-sub td { padding-top: 6px; padding-bottom: 6px; color: var(--color-ink-soft); font-size: 12.5px; }
  .st-scroll { overflow-x: auto; }
  .st-bar { height: 6px; border-radius: 999px; background: var(--color-chip); overflow: hidden; }
  .st-bar > span { display: block; height: 100%; border-radius: 999px; }
  .st-empty { padding: 18px 20px 20px; font-size: 13px; color: var(--color-ink-muted); border-top: 1px solid var(--color-line); }
  .st-tag { display: inline-flex; align-items: center; border-radius: 999px; padding: 1px 8px; font-size: 11.5px; font-weight: 600; white-space: nowrap; }
  .st-tag.warn { background: var(--color-warning-soft); color: var(--color-warning-ink); }
  .st-swatch { width: 10px; height: 10px; border-radius: 2px; flex: none; }
  .st-card a:focus-visible, .st-card button:focus-visible { outline: 2px solid var(--color-primary); outline-offset: -2px; }
`;
