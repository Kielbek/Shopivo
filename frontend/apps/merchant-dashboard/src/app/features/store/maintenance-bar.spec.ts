import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { MaintenanceBarComponent } from '@shopivo/shared-ui';
import { beforeEach, describe, expect, it } from 'vitest';

describe('MaintenanceBarComponent', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
  });

  async function render(notice: { enabled: boolean; message: string | null; until: string | null } | null): Promise<string> {
    const fixture = TestBed.createComponent(MaintenanceBarComponent);
    fixture.componentRef.setInput('notice', notice);
    fixture.componentRef.setInput('fallback', 'Zmiany wstrzymane.');
    await fixture.whenStable();
    return (fixture.nativeElement as HTMLElement).textContent?.replace(/\s+/g, ' ').trim() ?? '';
  }

  it('shows nothing when maintenance is off or unknown', async () => {
    expect(await render(null)).toBe('');
    expect(await render({ enabled: false, message: null, until: null })).toBe('');
  });

  it('shows the admin message, or the panel text, with the planned end in Polish time', async () => {
    expect(await render({ enabled: true, message: null, until: null })).toBe('Trwają prace serwisoweZmiany wstrzymane.');
    const soon = new Date(Date.now() + 5 * 60_000);
    const time = new Intl.DateTimeFormat('pl-PL', { hour: '2-digit', minute: '2-digit', timeZone: 'Europe/Warsaw' }).format(soon);
    const text = await render({ enabled: true, message: 'Aktualizujemy bazę.', until: soon.toISOString() });
    expect(text).toContain('Aktualizujemy bazę.');
    expect(text).toContain(time);
  });
});
