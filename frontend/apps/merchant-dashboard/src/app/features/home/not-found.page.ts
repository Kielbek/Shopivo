import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ButtonComponent, LogoComponent } from '@shopivo/shared-ui';
import { siteOrigin } from '../../shared/site-url';

@Component({
  selector: 'sv-not-found-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, ButtonComponent, LogoComponent],
  template: `
    <main class="flex min-h-dvh flex-col items-center justify-center bg-white px-5 py-10 text-center text-ink">
      <a routerLink="/" aria-label="Sklepoo"><sv-logo /></a>
      <img class="my-7 w-full max-w-[390px]" src="/_sklepo/art/404.webp" width="1536" height="1024" alt="" />
      <p class="text-sm font-semibold text-primary-strong">Błąd 404</p>
      <h1 class="mt-3 text-4xl font-semibold tracking-tight sm:text-5xl">Nie tędy droga.</h1>
      <p class="mt-4 max-w-sm text-ink-soft">Pod tym adresem nie ma strony. Sprawdź, czy w linku nie ma literówki.</p>
      <div class="mt-7 flex flex-wrap items-center justify-center gap-3">
        <a sv-button routerLink="/">Wróć do panelu</a>
        @if (site) { <a sv-button variant="secondary" [href]="site + '/pomoc'">Centrum pomocy</a> }
      </div>
    </main>
  `,
})
export class NotFoundPage {
  protected readonly site = siteOrigin();
}
