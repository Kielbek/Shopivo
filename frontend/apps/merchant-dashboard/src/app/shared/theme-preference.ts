import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, effect, inject, signal, untracked } from '@angular/core';
import { AccountApi, SessionStore } from '@shopivo/api-client';
import { PanelTheme } from '@shopivo/shared-models';
import { firstValueFrom } from 'rxjs';

export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'sv-theme';
const TO_SERVER: Record<ThemeChoice, PanelTheme> = { light: 'LIGHT', dark: 'DARK', system: 'SYSTEM' };
const FROM_SERVER: Record<PanelTheme, ThemeChoice> = { LIGHT: 'light', DARK: 'dark', SYSTEM: 'system' };

/**
 * Light or dark panel. The choice lives on the account, so every device opens the panel the same way; the browser keeps
 * a copy so public/theme-init.js can apply it before the first paint. "system" follows the operating system and
 * switches live when it changes.
 */
@Injectable({ providedIn: 'root' })
export class ThemePreference {
  private readonly doc = inject(DOCUMENT);
  private readonly session = inject(SessionStore);
  private readonly account = inject(AccountApi);
  private readonly media = this.doc.defaultView?.matchMedia?.('(prefers-color-scheme: dark)') ?? null;
  private readonly systemDark = signal(this.media?.matches ?? false);

  readonly choice = signal<ThemeChoice>(this.read());
  readonly dark = computed(() => this.choice() === 'dark' || (this.choice() === 'system' && this.systemDark()));

  constructor() {
    const onChange = (e: MediaQueryListEvent) => {
      this.systemDark.set(e.matches);
      this.apply();
    };
    this.media?.addEventListener?.('change', onChange);
    inject(DestroyRef).onDestroy(() => this.media?.removeEventListener?.('change', onChange));
    this.apply();

    // When the account loads: its saved choice wins. An account that never chose one takes over this browser's
    // choice once, so people who picked a theme before it was kept on the account do not lose it.
    effect(() => {
      const me = this.session.user();
      if (!me || me.mfaPending) return;
      untracked(() => {
        if (me.panelTheme) this.adopt(FROM_SERVER[me.panelTheme]);
        else if (this.choice() !== 'system') this.save(this.choice());
      });
    });
  }

  /**
   * Applies the choice at once and saves it on the account. Rejects when saving fails (the theme still applies on this
   * device); callers show the message, so this root service does not pull the UI library into the first bundle.
   */
  set(choice: ThemeChoice): Promise<void> {
    this.adopt(choice);
    return this.session.isAuthenticated() ? firstValueFrom(this.account.setPanelTheme(TO_SERVER[choice])) : Promise.resolve();
  }

  private adopt(choice: ThemeChoice): void {
    this.choice.set(choice);
    try {
      if (choice === 'system') this.doc.defaultView?.localStorage.removeItem(KEY);
      else this.doc.defaultView?.localStorage.setItem(KEY, choice);
    } catch {
      // Storage blocked (private mode): the choice still applies until the page is closed.
    }
    this.apply();
  }

  /** One-off move of this browser's choice onto the account; on failure the account stays empty and it is tried again next time. */
  private save(choice: ThemeChoice): void {
    this.account.setPanelTheme(TO_SERVER[choice]).subscribe({ error: () => undefined });
  }

  private apply(): void {
    const root = this.doc.documentElement;
    root.setAttribute('data-theme', this.dark() ? 'dark' : 'light');
    root.style.colorScheme = this.dark() ? 'dark' : 'light';
  }

  private read(): ThemeChoice {
    try {
      const v = this.doc.defaultView?.localStorage.getItem(KEY);
      return v === 'light' || v === 'dark' ? v : 'system';
    } catch {
      return 'system';
    }
  }
}
