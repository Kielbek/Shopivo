import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { InstallPrompt } from './shared/install-prompt';
import { ThemePreference } from './shared/theme-preference';
import { RouterOutlet } from '@angular/router';

@Component({
  selector: 'sv-root',
  imports: [RouterOutlet],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<router-outlet />`,
})
export class App {
  // Created at start so the panel follows a system light/dark switch on every page.
  private readonly theme = inject(ThemePreference);
  // Created at start: the browser offers installing the app once, early; also registers the service worker.
  private readonly install = inject(InstallPrompt);
}
