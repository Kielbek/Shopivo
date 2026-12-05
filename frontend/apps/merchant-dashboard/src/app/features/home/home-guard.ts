import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';

/** "/" shows the home page to visitors; a signed-in merchant (or one finishing the second login step) goes on. */
export const homeGuard: CanActivateFn = async () => {
  const user = await inject(SessionStore).ensureLoaded();
  if (!user) return true;
  return inject(Router).createUrlTree([user.mfaPending ? '/logowanie/weryfikacja' : '/start']);
};
