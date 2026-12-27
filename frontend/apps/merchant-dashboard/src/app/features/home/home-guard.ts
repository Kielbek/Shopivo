import { inject } from '@angular/core';
import { ActivatedRouteSnapshot, CanActivateFn, Router, RouterStateSnapshot } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';
import { siteOrigin } from '../../shared/site-url';

/**
 * The panel has no pages of its own for visitors: "/" sends a signed-in merchant (or one finishing the second login
 * step) on into the panel and everybody else to the sign-in page.
 */
export const homeGuard: CanActivateFn = async () => {
  // Both injected before the await: after it the guard is outside the injection context
  const router = inject(Router);
  const user = await inject(SessionStore).ensureLoaded();
  if (!user) return router.createUrlTree(['/logowanie']);
  return router.createUrlTree([user.mfaPending ? '/logowanie/weryfikacja' : '/start']);
};

/**
 * Old addresses of the website pages the panel used to carry (/cennik, /regulamin…): the browser goes to the same
 * page on the website. Without a known website address the visitor lands on the sign-in page.
 */
export const toWebsite: CanActivateFn = (_route: ActivatedRouteSnapshot, state: RouterStateSnapshot) => {
  const origin = siteOrigin();
  if (!origin) return inject(Router).createUrlTree(['/logowanie']);
  location.replace(origin + state.url);
  return false;
};
