import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { AccountApi } from '@shopivo/api-client';
import { BadgeComponent, ButtonComponent, DatePipe, LoadingComponent, describeUserAgent, icons, rxResource } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';

@Component({
  selector: 'sv-account-devices',
  imports: [LucideDynamicIcon, BadgeComponent, ButtonComponent, LoadingComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
                    <section aria-labelledby="h-devices">
            <div class="flex flex-wrap items-end justify-between gap-3">
              <div>
                <h2 id="h-devices" class="acc-h">Urządzenia i sesje</h2>
                <p class="acc-p">Gdzie jesteś zalogowany. Nie rozpoznajesz urządzenia? Wyloguj je i zmień hasło.</p>
              </div>
              @if ((sessions.value()?.length ?? 0) > 1) {
                <button sv-button variant="secondary" size="sm" (click)="revokeOthers()">Wyloguj pozostałe</button>
              }
            </div>
            <div class="sv-card mt-3 overflow-hidden p-0">
              @if (sessions.isLoading() && !sessions.value()) {
                <sv-loading variant="table" [rows]="2" />
              } @else {
                <ul class="divide-y divide-line">
                  @for (s of sessions.value(); track s.id) {
                    <li class="flex items-center gap-3 px-5 py-3.5">
                      <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-canvas text-ink-soft">
                        <svg [lucideIcon]="isMobile(s.userAgent) ? icons.smartphone : icons.monitor" [size]="18" [strokeWidth]="1.75" />
                      </span>
                      <div class="min-w-0 flex-1">
                        <p class="flex items-center gap-2 truncate text-[13.5px] font-medium text-ink">{{ device(s.userAgent) }}
                          @if (s.current) {<sv-badge tone="success">To urządzenie</sv-badge>}</p>
                        <p class="truncate text-[12.5px] text-ink-muted">{{ s.ipAddress ?? 'IP nieznany' }} · @if (s.current) {aktywna teraz} @else {ostatnio <time [attr.datetime]="s.lastSeenAt" [title]="s.lastSeenAt | svDate">{{ s.lastSeenAt | svDate: 'relative' }}</time>}</p>
                      </div>
                      @if (!s.current) {<button sv-button variant="ghost" size="sm" (click)="revoke(s.id)">Wyloguj</button>}
                    </li>
                  }
                </ul>
              }
            </div>
          </section>

  `,
  styles: `
    .acc-h { font-size: 17px; font-weight: 600; letter-spacing: -0.01em; color: var(--color-ink); }
    .acc-p { margin-top: 0.2rem; font-size: 13px; line-height: 1.55; color: var(--color-ink-soft); }
  `,
})
export class AccountDevicesPage {
  private readonly api = inject(AccountApi);
  protected readonly icons = icons;
  protected readonly device = describeUserAgent;
  protected readonly sessions = rxResource({ stream: () => this.api.sessions() });

  protected isMobile(ua: string | null): boolean {
    return !!ua && /Android|iPhone|iPad|Mobile/i.test(ua);
  }

  async revoke(id: string): Promise<void> {
    await firstValueFrom(this.api.revokeSession(id));
    this.sessions.reload();
  }

  async revokeOthers(): Promise<void> {
    await firstValueFrom(this.api.revokeOtherSessions());
    this.sessions.reload();
  }
}
