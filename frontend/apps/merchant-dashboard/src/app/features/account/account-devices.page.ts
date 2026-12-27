import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { AccountApi, ApiError } from '@shopivo/api-client';
import { SessionInfo } from '@shopivo/shared-models';
import { ButtonComponent, DatePipe, DialogComponent, LoadingComponent, ToastService, describeUserAgent, icons, rxResource } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';
import { firstValueFrom } from 'rxjs';
import { AccountCardComponent, AccountPageComponent } from './account-ui';

const VISIBLE = 5;

@Component({
  selector: 'sv-account-devices',
  imports: [NgTemplateOutlet, LucideDynamicIcon, ButtonComponent, LoadingComponent, DatePipe, DialogComponent, AccountPageComponent, AccountCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-acc-page heading="Urządzenia" description="Gdzie jesteś zalogowany. Nie rozpoznajesz urządzenia? Wyloguj je i zmień hasło.">
      @if (sessions.isLoading() && !sessions.value()) {
        <div class="sv-card overflow-hidden p-0"><sv-loading variant="table" [rows]="3" /></div>
      } @else {
        @if (current(); as s) {
          <sv-acc-card heading="To urządzenie" [flush]="true">
            <ng-container *ngTemplateOutlet="row; context: { $implicit: s }" />
          </sv-acc-card>
        }

        <sv-acc-card heading="Inne urządzenia" [flush]="others().length > 0"
          [description]="others().length ? sessionsLabel(others().length) : 'Nie jesteś zalogowany nigdzie indziej.'">
          @if (others().length > 1) {
            <button card-actions sv-button variant="secondary" size="sm" (click)="confirmAll.set(true)">Wyloguj wszystkie</button>
          }
          @if (others().length) {
            <ul class="divide-y divide-line">
              @for (s of shown(); track s.id) {
                <li><ng-container *ngTemplateOutlet="row; context: { $implicit: s }" /></li>
              }
            </ul>
            @if (others().length > visible) {
              <button type="button" class="w-full border-t border-line px-5 py-3 text-left text-[13px] font-medium text-ink-soft hover:bg-hover hover:text-ink"
                (click)="expanded.set(!expanded())">
                {{ expanded() ? 'Pokaż mniej' : 'Pokaż wszystkie (' + others().length + ')' }}
              </button>
            }
          }
        </sv-acc-card>
      }
    </sv-acc-page>

    <ng-template #row let-s>
      <div class="flex items-center gap-3 px-5 py-3.5">
        <span class="flex size-9 shrink-0 items-center justify-center rounded-[10px] border border-line text-ink-soft">
          <svg [lucideIcon]="isMobile(s.userAgent) ? icons.smartphone : icons.monitor" [size]="17" [strokeWidth]="1.75" />
        </span>
        <div class="min-w-0 flex-1">
          <p class="truncate text-[13.5px] font-medium text-ink">{{ device(s.userAgent) }}</p>
          <p class="truncate text-[12.5px] text-ink-muted">
            {{ s.ipAddress ?? 'IP nieznany' }} ·
            @if (s.current) {aktywne teraz} @else {ostatnio <time [attr.datetime]="s.lastSeenAt" [title]="s.lastSeenAt | svDate">{{ s.lastSeenAt | svDate: 'relative' }}</time>}
            <span class="hidden sm:inline"> · zalogowano {{ s.createdAt | svDate }}</span>
          </p>
        </div>
        @if (!s.current) {<button sv-button variant="ghost" size="sm" [loading]="busy() === s.id" (click)="revoke(s)">Wyloguj</button>}
      </div>
    </ng-template>

    <sv-dialog heading="Wylogować wszystkie inne urządzenia?" [open]="confirmAll()" (closed)="confirmAll.set(false)">
      <p class="text-[13px] text-ink-soft">Zostaniesz zalogowany tylko tutaj. Na pozostałych {{ others().length }} urządzeniach trzeba będzie zalogować się ponownie.</p>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="confirmAll.set(false)">Anuluj</button>
        <button sv-button type="button" [loading]="busy() === 'all'" (click)="revokeOthers()">Wyloguj wszystkie</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class AccountDevicesPage {
  private readonly api = inject(AccountApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly visible = VISIBLE;
  protected readonly device = describeUserAgent;
  protected readonly sessions = rxResource({ stream: () => this.api.sessions() });
  protected readonly expanded = signal(false);
  protected readonly confirmAll = signal(false);
  protected readonly busy = signal<string | null>(null);
  protected readonly current = computed(() => this.sessions.value()?.find((s) => s.current) ?? null);
  protected readonly others = computed(() => (this.sessions.value() ?? []).filter((s) => !s.current));
  protected readonly shown = computed(() => (this.expanded() ? this.others() : this.others().slice(0, VISIBLE)));

  protected isMobile(ua: string | null): boolean {
    return !!ua && /Android|iPhone|iPad|Mobile/i.test(ua);
  }

  protected sessionsLabel(n: number): string {
    const word = n === 1 ? 'sesja' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'sesje' : 'sesji';
    return `${n} ${word} na innych urządzeniach lub w innych przeglądarkach.`;
  }

  async revoke(s: SessionInfo): Promise<void> {
    this.busy.set(s.id);
    try {
      await firstValueFrom(this.api.revokeSession(s.id));
      this.sessions.reload();
      this.toast.success(`Wylogowano: ${describeUserAgent(s.userAgent)}.`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  async revokeOthers(): Promise<void> {
    this.busy.set('all');
    try {
      await firstValueFrom(this.api.revokeOtherSessions());
      this.confirmAll.set(false);
      this.sessions.reload();
      this.toast.success('Wylogowano wszystkie inne urządzenia.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }
}
