import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';
import { homeGuard } from './home-guard';

function run(user: unknown, fragment: string | null = null) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: SessionStore, useValue: { ensureLoaded: () => Promise.resolve(user) } }],
  });
  return TestBed.runInInjectionContext(() => homeGuard({ fragment } as never, {} as never)) as Promise<boolean | UrlTree>;
}

describe('homeGuard', () => {
  it('shows the home page to visitors', async () => {
    expect(await run(null)).toBe(true);
  });

  it('sends a signed-in merchant to the panel (the session loads asynchronously)', async () => {
    const result = await run({ mfaPending: false });
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/start');
  });

  it('shows a section of the page to a signed-in merchant who follows a link to it', async () => {
    expect(await run({ mfaPending: false }, 'faq')).toBe(true);
  });

  it('sends a merchant finishing the second login step to the verification', async () => {
    const result = await run({ mfaPending: true });
    expect(TestBed.inject(Router).serializeUrl(result as UrlTree)).toBe('/logowanie/weryfikacja');
  });
});
