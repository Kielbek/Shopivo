import { DOCUMENT } from '@angular/common';
import { Injectable, inject, signal } from '@angular/core';

/** Chrome/Edge's install offer (`beforeinstallprompt`), not in the DOM typings. */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

/**
 * Keeps the browser's "install this app" offer so the panel can show its own button for it, and registers the
 * service worker (push notifications). Started with the app: the browser fires the offer once, early. Kept free of
 * the UI library so it does not grow the first bundle.
 */
@Injectable({ providedIn: 'root' })
export class InstallPrompt {
  private readonly win = inject(DOCUMENT).defaultView;
  private event: InstallPromptEvent | null = null;
  /** True while the browser offers to install the panel. */
  readonly available = signal(false);
  /** True when the panel runs as an installed app (own window, no browser bar). */
  readonly installed = signal(!!this.win?.matchMedia?.('(display-mode: standalone)').matches
    || (this.win?.navigator as { standalone?: boolean } | undefined)?.standalone === true);

  constructor() {
    this.win?.addEventListener('beforeinstallprompt', (e) => {
      e.preventDefault();
      this.event = e as InstallPromptEvent;
      this.available.set(true);
    });
    this.win?.addEventListener('appinstalled', () => {
      this.event = null;
      this.available.set(false);
      this.installed.set(true);
    });
    if (this.win && 'serviceWorker' in this.win.navigator && this.win.isSecureContext) {
      this.win.navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
  }

  /** Shows the browser's install dialog; true when the user installed the panel. */
  async install(): Promise<boolean> {
    if (!this.event) return false;
    const e = this.event;
    this.event = null;
    this.available.set(false);
    await e.prompt();
    return (await e.userChoice).outcome === 'accepted';
  }
}
