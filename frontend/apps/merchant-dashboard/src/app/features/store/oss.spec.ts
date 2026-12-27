import type { OssReport } from '@shopivo/api-client';
import { parsePercent, percentText, reportCsv } from './oss.page';

describe('VAT OSS', () => {
  it('reads and shows rates as percentages', () => {
    expect(percentText(1900)).toBe('19');
    expect(percentText(2550)).toBe('25,5');
    expect(percentText(null)).toBe('');
    expect(parsePercent('19')).toBe(1900);
    expect(parsePercent('25,5')).toBe(2550);
    expect(parsePercent(' 7 % ')).toBe(700);
    expect(parsePercent('')).toBeNull();
    expect(Number.isNaN(parsePercent('31') as number)).toBe(true);
    expect(Number.isNaN(parsePercent('abc') as number)).toBe(true);
  });

  it('exports the report for a Polish spreadsheet', () => {
    const r: OssReport = {
      year: 2026, quarter: 4, from: '2026-10-01', to: '2026-12-31', ecbRate: 4, orders: 1, unknownRate: 0, totalVatEur: 7.08,
      countries: [{ country: 'DE', countryName: 'Niemcy', vatPlnMinor: 2831, vatEur: 7.08 }],
      rows: [{ country: 'DE', countryName: 'Niemcy', rateBps: 1900, currency: 'PLN', grossMinor: 13300, netMinor: 11176, vatMinor: 2124,
        netPlnMinor: 11176, vatPlnMinor: 2124, netEur: 27.94, vatEur: 5.31 }],
    };
    const lines = reportCsv(r).trim().split('\r\n');
    expect(lines[0]).toBe('Kraj;Stawka VAT;Waluta;Brutto;Netto;VAT;Netto PLN;VAT PLN;Netto EUR;VAT EUR');
    expect(lines[1]).toBe('DE;19%;PLN;133,00;111,76;21,24;111,76;21,24;27,94;5,31');
  });
});
