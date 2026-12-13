import { ApplicationRef, Injector, runInInjectionContext, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { rxResource } from '@shopivo/shared-ui';
import { of, throwError } from 'rxjs';

async function settle(): Promise<void> {
  await TestBed.inject(ApplicationRef).whenStable();
}

describe('rxResource (panel wrapper)', () => {
  it('returns undefined instead of throwing while the request failed, and recovers on success', async () => {
    const fail = signal(true);
    const r = runInInjectionContext(TestBed.inject(Injector), () =>
      rxResource({ params: () => ({ fail: fail() }), stream: ({ params }) => (params.fail ? throwError(() => new Error('500')) : of([1, 2])) }));
    await settle();
    expect(r.error()).toBeTruthy();
    expect(() => r.value()).not.toThrow();
    expect(r.value()).toBeUndefined();
    expect(r.hasValue()).toBe(false);

    fail.set(false);
    await settle();
    expect(r.error()).toBeUndefined();
    expect(r.value()).toEqual([1, 2]);
  });

  it('keeps set() and update() working', async () => {
    const r = runInInjectionContext(TestBed.inject(Injector), () => rxResource({ stream: () => of(1) }));
    await settle();
    r.value.update((v) => (v ?? 0) + 1);
    expect(r.value()).toBe(2);
    r.value.set(5);
    expect(r.value()).toBe(5);
  });
});
