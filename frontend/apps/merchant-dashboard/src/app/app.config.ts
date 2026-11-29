import { ApplicationConfig, provideBrowserGlobalErrorListeners, provideZonelessChangeDetection } from '@angular/core';
import { TitleStrategy, provideRouter, withComponentInputBinding, withInMemoryScrolling, withRouterConfig } from '@angular/router';
import { provideShopivoApi } from '@shopivo/api-client';
import { routes } from './app.routes';
import { ShopivoTitleStrategy } from './shared/title-strategy';

export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideZonelessChangeDetection(),
    provideRouter(routes, withComponentInputBinding(), withInMemoryScrolling({ scrollPositionRestoration: 'top' }),
      // A blocked "back" (unsaved changes) keeps the browser history where it was
      withRouterConfig({ canceledNavigationResolution: 'computed' })),
    provideShopivoApi(),
    { provide: TitleStrategy, useClass: ShopivoTitleStrategy },
  ],
};
