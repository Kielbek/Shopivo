import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';

/**
 * "/" shows the home page to visitors; a signed-in merchant (or one finishing the second login step) goes on. A link
 * to one of its sections ("/#faq", from the pricing or contact page) shows the page to everybody.
 */
export const homeGuard: CanActivateFn = async (route) => {
  if (route?.fragment) return true;
  // Both injected before the await: after it the guard is outside the injection context
  const router = inject(Router);
  const user = await inject(SessionStore).ensureLoaded();
  if (!user) return true;
  return router.createUrlTree([user.mfaPending ? '/logowanie/weryfikacja' : '/start']);
};
