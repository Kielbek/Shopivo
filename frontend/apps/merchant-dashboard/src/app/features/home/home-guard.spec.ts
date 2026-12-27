import { TestBed } from '@angular/core/testing';
import { Router, UrlTree, provideRouter } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';
import { siteOrigin, siteUrl } from '../../shared/site-url';
import { homeGuard } from './home-guard';

function run(user: unknown) {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: SessionStore, useValue: { ensureLoaded: () => Promise.resolve(user) } }],
  });
  return TestBed.runInInjectionContext(() => homeGuard({} as never, {} as never)) as Promise<boolean | UrlTree>;
}

const url = async (user: unknown) => {
  const result = await run(user);
  return TestBed.inject(Router).serializeUrl(result as UrlTree);
};

describe('homeGuard', () => {
  it('sends visitors to the sign-in page (the panel has no home page of its own)', async () => {
    expect(await url(null)).toBe('/logowanie');
  });

  it('sends a signed-in merchant to the panel (the session loads asynchronously)', async () => {
    expect(await url({ mfaPending: false })).toBe('/start');
  });

  it('sends a merchant finishing the second login step to the verification', async () => {
    expect(await url({ mfaPending: true })).toBe('/logowanie/weryfikacja');
  });
});

describe('siteUrl', () => {
  const at = (protocol: string, hostname: string) => ({ protocol, hostname, origin: `${protocol}//${hostname}` });

  it('points the production panel at the website on the main domain', () => {
    expect(siteUrl('/regulamin', at('https:', 'panel.sklepo.pl'))).toBe('https://sklepo.pl/regulamin');
  });

  it('points local development at the SSR server on port 4000', () => {
    expect(siteOrigin(at('http:', 'localhost'))).toBe('http://localhost:4000');
  });

  it('never points the panel at itself when the website address is unknown', () => {
    expect(siteOrigin(at('https:', 'sklepo.pl'))).toBeNull();
  });
});
