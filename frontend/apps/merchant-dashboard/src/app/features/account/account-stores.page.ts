import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { StoresApi } from '@shopivo/api-client';
import { MyStore, STORE_ROLE_LABELS } from '@shopivo/shared-models';
import { BadgeComponent, ButtonComponent, LoadingComponent, icons, rxResource } from '@shopivo/shared-ui';
import { LucideDynamicIcon } from '@lucide/angular';

@Component({
  selector: 'sv-account-stores',
  imports: [RouterLink, LucideDynamicIcon, BadgeComponent, ButtonComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="h-stores">
      <div class="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="h-stores" class="acc-h">Sklepy</h2>
          <p class="acc-p">Sklepy, do których masz dostęp, i Twoja rola w każdym z nich.</p>
        </div>
        <a sv-button variant="secondary" size="sm" routerLink="/nowy-sklep"><svg [lucideIcon]="icons.plus" />Nowy sklep</a>
      </div>
      <div class="sv-card mt-4 overflow-hidden p-0">
        @if (stores.isLoading() && !stores.value()) {
          <sv-loading variant="table" [rows]="2" />
        } @else {
          <ul class="divide-y divide-line">
            @for (st of stores.value(); track st.tenantId) {
              <li class="flex items-center gap-3 px-5 py-3.5" [class.opacity-70]="st.tenantStatus !== 'ACTIVE'">
                @if (st.icon) {
                  <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] border border-line bg-white p-1.5">
                    <img [src]="st.icon" alt="" class="size-full object-contain" />
                  </span>
                } @else {
                  <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px] bg-neon text-[13px] font-semibold text-on-neon" aria-hidden="true">{{ initials(st.name) }}</span>
                }
                <span class="min-w-0 flex-1">
                  @if (st.tenantStatus === 'ACTIVE') {
                    <a class="block truncate text-[13.5px] font-medium text-ink hover:underline" [routerLink]="['/sklep', st.tenantId]">{{ st.name }}</a>
                  } @else {
                    <span class="block truncate text-[13.5px] font-medium text-ink">{{ st.name }}</span>
                  }
                  <span class="block truncate text-[12.5px] text-ink-muted">{{ st.primaryHostname || st.slug }} · {{ roleLabels[st.role] }}</span>
                </span>
                <sv-badge [tone]="st.tenantStatus !== 'ACTIVE' ? 'danger' : st.status === 'PUBLISHED' ? 'success' : 'neutral'">{{ storeStatus(st) }}</sv-badge>
                @if (st.tenantStatus === 'ACTIVE') {
                  <span class="hidden sm:block"><a sv-button variant="ghost" size="sm" [routerLink]="['/sklep', st.tenantId]">Otwórz panel</a></span>
                }
              </li>
            } @empty {
              <li class="px-5 py-8 text-center text-[13px] text-ink-muted">Nie masz jeszcze dostępu do żadnego sklepu.</li>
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
export class AccountStoresPage {
  private readonly storesApi = inject(StoresApi);
  protected readonly icons = icons;
  protected readonly roleLabels = STORE_ROLE_LABELS;
  protected readonly stores = rxResource({ stream: () => this.storesApi.myStores() });

  protected initials(name: string): string {
    return name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]!.toUpperCase()).join('');
  }

  protected storeStatus(st: MyStore): string {
    if (st.tenantStatus === 'SUSPENDED') return 'Zawieszony';
    if (st.tenantStatus === 'CLOSED') return 'Zamknięty';
    return st.status === 'PUBLISHED' ? 'Opublikowany' : st.status === 'SUSPENDED' ? 'Wstrzymany' : 'Szkic';
  }
}
