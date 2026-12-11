import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TrackingApi } from '@shopivo/api-client';
import { of } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StoreContext } from '../store/store-context';
import { TrackingTagsComponent } from './tracking-tags';

describe('TrackingTagsComponent', () => {
  it('validates the id and saves it without touching the other tags', async () => {
    const api = { get: vi.fn(() => of({ ga4Id: null, gtmId: null, metaPixelId: '1234567890' })), save: vi.fn((_t: string, v: unknown) => of(v)) };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: TrackingApi, useValue: api },
        { provide: StoreContext, useValue: { tenantId: () => 't1', can: () => true } }],
    });
    const fixture = TestBed.createComponent(TrackingTagsComponent);
    fixture.componentRef.setInput('only', 'ga4');
    await fixture.whenStable();
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const input = el.querySelector<HTMLInputElement>('#tag-id')!;
    input.value = 'UA-12345';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(el.textContent).toContain('Wpisz identyfikator w postaci G-XXXXXXXXXX.');
    input.value = 'g-abc123xyz';
    input.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();
    el.querySelector<HTMLButtonElement>('button[type=submit]')!.click();
    await fixture.whenStable();
    expect(api.save).toHaveBeenCalledWith('t1', { ga4Id: 'G-ABC123XYZ', gtmId: null, metaPixelId: '1234567890' });
  });
});
