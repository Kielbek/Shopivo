/** Polish working days for "when does my order ship" (Sklep i zakupy → Czas wysyłki): storefront and panel preview. */
/** Polish public holidays (no parcels leave): fixed days plus Easter Monday and Corpus Christi; Christmas Eve since 2025. */
export function polishHoliday(iso: string): boolean {
  const [y, m, d] = iso.split('-').map(Number);
  const md = `${m}-${d}`;
  if (['1-1', '1-6', '5-1', '5-3', '8-15', '11-1', '11-11', '12-25', '12-26'].includes(md) || (md === '12-24' && y >= 2025)) return true;
  // Easter Sunday (anonymous Gregorian algorithm)
  const a = y % 19, b = Math.floor(y / 100), c = y % 100, dd = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3), h = (19 * a + b - dd - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7, mm = Math.floor((a + 11 * h + 22 * l) / 451);
  const easter = Date.UTC(y, Math.floor((h + l - 7 * mm + 114) / 31) - 1, ((h + l - 7 * mm + 114) % 31) + 1);
  const day = Date.UTC(y, m - 1, d);
  return day === easter + 864e5 || day === easter + 60 * 864e5;
}
function addDays(iso: string, n: number): string {
  return new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
}
function workingDay(iso: string): boolean {
  const wd = new Date(iso + 'T00:00:00Z').getUTCDay();
  return wd !== 0 && wd !== 6 && !polishHoliday(iso);
}
const ON_DAY = ['w niedzielę', 'w poniedziałek', 'we wtorek', 'w środę', 'w czwartek', 'w piątek', 'w sobotę'];
export interface DispatchDay {
  /** What the customer reads, e.g. "Zamów do 14:00, a wyślemy dziś." */
  text: string;
  today: boolean;
  /** The ship day, YYYY-MM-DD (Polish date). */
  date: string;
  cutoff: string;
}

/**
 * The day an order placed `now` leaves: `days` Polish working days on. Orders after `cutoff` (HH:MM, Polish time) or on
 * a day off count from the next working day.
 */
export function dispatchDay(days: number, cutoffIn: string | null | undefined, now = new Date()): DispatchDay {
  const cutoff = cutoffIn && /^([01]\d|2[0-3]):[0-5]\d$/.test(cutoffIn) ? cutoffIn : '14:00';
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Warsaw', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
  const clock = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: 'Europe/Warsaw' }).format(now);
  let day = today;
  if (!workingDay(day) || clock >= cutoff) {
    do day = addDays(day, 1); while (!workingDay(day));
  }
  for (let left = days; left > 0; left--) {
    do day = addDays(day, 1); while (!workingDay(day));
  }
  const date = new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(day + 'T00:00:00Z'));
  const latest = days > 0 ? 'najpóźniej ' : '';
  const text = day === today ? `Zamów do ${cutoff}, a wyślemy dziś.`
    : day === addDays(today, 1) ? `Wyślemy ${latest}jutro, ${date}.`
    : `Wyślemy ${latest}${ON_DAY[new Date(day + 'T00:00:00Z').getUTCDay()]}, ${date}.`;
  return { text, today: day === today, date: day, cutoff };
}
