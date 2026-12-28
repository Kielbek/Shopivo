import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { AlertComponent } from './alert';
import { ButtonComponent } from './button';
import { icons } from './icons';

/** What a store's panel shows of an announcement from the platform team. */
export interface AnnouncementView {
  title: string;
  body: string;
  tone: 'INFO' | 'WARNING';
  linkUrl: string | null;
  linkLabel: string | null;
  dismissible: boolean;
}

/**
 * An announcement from the Sklepoo team above the merchant panel's pages (also the admin panel's preview). A link starting
 * with "/" opens a page of the current store's panel ({@link base}); a full https:// address opens in a new tab.
 */
@Component({
  selector: 'sv-announcement-bar',
  imports: [AlertComponent, ButtonComponent, RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let n = notice();
    <sv-alert [tone]="n.tone === 'WARNING' ? 'warning' : 'info'" [heading]="n.title || 'Tytuł komunikatu'">
      <div class="@container"><div class="flex flex-col gap-3 @lg:flex-row @lg:items-start @lg:justify-between">
        <span class="min-w-0 whitespace-pre-line break-words">{{ n.body || 'Treść komunikatu.' }}</span>
        @if (n.linkUrl && n.linkLabel || n.dismissible) {
          <div class="flex shrink-0 items-center gap-1.5">
            @if (n.linkUrl && n.linkLabel) {
              @if (external()) {
                <a sv-button size="sm" variant="secondary" [href]="n.linkUrl" target="_blank" rel="noopener noreferrer">{{ n.linkLabel }}<svg [lucideIcon]="icons.external" /></a>
              } @else if (preview()) {
                <a sv-button size="sm" variant="secondary" aria-disabled="true" class="pointer-events-none">{{ n.linkLabel }}</a>
              } @else {
                <a sv-button size="sm" variant="secondary" [routerLink]="internal()">{{ n.linkLabel }}</a>
              }
            }
            @if (n.dismissible) {
              <button type="button" class="grid size-8 place-items-center rounded-full text-ink-muted transition hover:bg-black/5 hover:text-ink"
                aria-label="Zamknij komunikat" (click)="dismissed.emit()"><svg [lucideIcon]="icons.close" [size]="16" /></button>
            }
          </div>
        }
      </div></div>
    </sv-alert>
  `,
})
export class AnnouncementBarComponent {
  protected readonly icons = icons;
  readonly notice = input.required<AnnouncementView>();
  /** The store panel's base path, e.g. `/sklep/<id>`; links starting with "/" are opened under it. */
  readonly base = input('');
  /** Admin preview: the in-panel link is shown but does not navigate. */
  readonly preview = input(false);
  readonly dismissed = output<void>();

  protected readonly external = computed(() => /^https:\/\//.test(this.notice().linkUrl ?? ''));
  protected readonly internal = computed(() => this.base() + (this.notice().linkUrl ?? ''));
}
