import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, computed, inject, signal } from '@angular/core';

export type ThemeChoice = 'light' | 'dark' | 'system';

const KEY = 'sv-theme';

/**
 * Light or dark panel, remembered in this browser. "system" follows the operating system and switches live when it
 * changes. public/theme-init.js applies the same choice before the first paint.
 */
@Injectable({ providedIn: 'root' })
export class ThemePreference {
  private readonly doc = inject(DOCUMENT);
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
  }

  set(choice: ThemeChoice): void {
    this.choice.set(choice);
    try {
      if (choice === 'system') this.doc.defaultView?.localStorage.removeItem(KEY);
      else this.doc.defaultView?.localStorage.setItem(KEY, choice);
    } catch {
      // Storage blocked (private mode): the choice still applies until the page is closed.
    }
    this.apply();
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
