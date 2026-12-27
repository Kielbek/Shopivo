import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { RecentFigures, SessionStore } from '@shopivo/api-client';
import { firstValueFrom, of, toArray } from 'rxjs';
import { describe, expect, it } from 'vitest';

function setup(userId: string | null) {
  const user = signal<{ id: string } | null>(userId ? { id: userId } : null);
  TestBed.configureTestingModule({ providers: [{ provide: SessionStore, useValue: { user } }] });
  return { figures: TestBed.inject(RecentFigures), user };
}

describe('RecentFigures', () => {
  it('shows the last answer at once and then the fresh one', async () => {
    const { figures } = setup('u1');
    expect(await firstValueFrom(figures.get('/r', of(1)).pipe(toArray()))).toEqual([1]);
    expect(await firstValueFrom(figures.get('/r', of(2)).pipe(toArray()))).toEqual([1, 2]);
    expect(await firstValueFrom(figures.get('/other', of(3)).pipe(toArray()))).toEqual([3]);
  });

  it('never shows one account the figures of another', async () => {
    const { figures, user } = setup('u1');
    await firstValueFrom(figures.get('/r', of(1)).pipe(toArray()));
    user.set({ id: 'u2' });
    expect(await firstValueFrom(figures.get('/r', of(2)).pipe(toArray()))).toEqual([2]);
    user.set(null);
    expect(await firstValueFrom(figures.get('/r', of(3)).pipe(toArray()))).toEqual([3]);
  });
});
