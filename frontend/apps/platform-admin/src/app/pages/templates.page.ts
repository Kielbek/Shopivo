import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { LucideDynamicIcon } from '@lucide/angular';
import { AdminApi, AdminTemplate, ApiError, SessionStore, StoresApi } from '@shopivo/api-client';
import {
  AlertComponent, BadgeComponent, ButtonComponent, ConfirmService, LoadingComponent, PageHeaderComponent, ToastService, icons, plural,
  rxResource,
} from '@shopivo/shared-ui';
import { catchError, of } from 'rxjs';

/**
 * "Motywy": the platform's store templates — what each is, how many stores use it, and whether new stores may choose
 * it. Hiding a template takes it out of the merchant gallery and the new-store wizard; stores using it keep it.
 */
@Component({
  selector: 'sv-admin-templates',
  imports: [AlertComponent, BadgeComponent, ButtonComponent, LoadingComponent, LucideDynamicIcon, PageHeaderComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .cover { display: block; aspect-ratio: 800 / 538; width: 100%; object-fit: cover; object-position: top; background: var(--color-hover); }
  `,
  template: `
    <sv-page-header title="Motywy"
      description="Szablony sklepów dostępne na platformie. Ukryty szablon znika z galerii i kreatora sklepu, a sklepy, które już go używają, zachowują go." />

    @if (list.error()) {
      <sv-alert tone="error" class="mt-6">Nie udało się pobrać szablonów.</sv-alert>
    } @else if (list.value(); as items) {
      <ul class="mt-6 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
        @for (t of items; track t.code) {
          <li class="flex flex-col overflow-hidden rounded-xl border border-line bg-surface">
            @if (!failed().has(t.code)) {
              <img class="cover border-b border-line" [src]="'/_sklepo/szablony/' + t.code.toLowerCase() + '.webp'" alt="" width="800" height="538"
                loading="lazy" (error)="markFailed(t.code)" [class.opacity-60]="!t.available" />
            } @else {
              <div class="cover border-b border-line"></div>
            }
            <div class="flex flex-1 flex-col p-5">
              <div class="flex items-start justify-between gap-3">
                <h2 class="text-[15px] font-semibold text-ink">{{ t.name }}</h2>
                @if (t.isDefault) {
                  <sv-badge tone="neutral">Domyślny</sv-badge>
                } @else if (!t.available) {
                  <sv-badge tone="warning">Ukryty</sv-badge>
                }
              </div>
              <p class="mt-1.5 text-[13px] leading-5 text-ink-soft">{{ t.description }}</p>
              <div class="mt-4 flex items-center gap-3">
                <div class="flex -space-x-1" role="img" [attr.aria-label]="'Kolory szablonu ' + t.name">
                  @for (c of t.colors; track $index) {<span class="size-4 rounded-full ring-2 ring-surface" [style.background]="c"></span>}
                </div>
                <p class="text-[13px] text-ink-muted">
                  @if (t.version) {Wersja {{ t.version }} · }{{ sections(t.sections) }} · {{ stores(t.stores) }}
                </p>
              </div>
              <div class="mt-auto flex flex-wrap items-center gap-2 pt-5">
                @if (demoHref(t.code); as href) {
                  <a sv-button variant="secondary" size="sm" [href]="href" target="_blank" rel="noopener">
                    <svg [lucideIcon]="icons.eye" />Przykładowy sklep
                  </a>
                }
                @if (isAdmin && !t.isDefault) {
                  <button sv-button variant="secondary" size="sm" type="button" [loading]="saving() === t.code" (click)="toggle(t)">
                    {{ t.available ? 'Ukryj w galerii' : 'Przywróć w galerii' }}
                  </button>
                }
              </div>
            </div>
          </li>
        }
      </ul>
      @if (!isAdmin) {<p class="mt-4 text-[13px] text-ink-muted">Dostępność szablonów zmienia tylko administrator platformy.</p>}
    } @else {
      <sv-loading class="mt-10" />
    }
  `,
})
export class TemplatesPage {
  private readonly api = inject(AdminApi);
  private readonly toast = inject(ToastService);
  private readonly confirm = inject(ConfirmService);
  protected readonly icons = icons;
  protected readonly isAdmin = inject(SessionStore).user()?.platformRole === 'PLATFORM_ADMIN';

  protected readonly list = rxResource({ stream: () => this.api.templates() });
  protected readonly saving = signal<string | null>(null);
  protected readonly failed = signal(new Set<string>());
  private readonly config = toSignal(inject(StoresApi).config().pipe(catchError(() => of(null))), { initialValue: null });

  /** The template's public demo store (example products, buying switched off), as in the merchant gallery. */
  protected readonly demoBase = computed(() => {
    const c = this.config();
    if (!c?.platformDomain || !c.storefrontUrlTemplate.includes('{host}')) return null;
    const base = c.storefrontUrlTemplate.replace('{host}', `demo.${c.platformDomain}`).replace(/\/+$/, '');
    return /^https?:\/\//.test(base) ? base : null;
  });

  protected demoHref(code: string): string | null {
    const base = this.demoBase();
    return base ? `${base}/?szablon=${encodeURIComponent(code)}` : null;
  }

  protected sections(n: number): string {
    return plural(n, 'sekcja', 'sekcje', 'sekcji');
  }

  protected stores(n: number): string {
    return n === 0 ? 'nie używa go żaden sklep' : plural(n, 'sklep', 'sklepy', 'sklepów');
  }

  protected markFailed(code: string): void {
    this.failed.update((s) => new Set(s).add(code));
  }

  async toggle(t: AdminTemplate): Promise<void> {
    if (t.available) {
      const ok = await this.confirm.ask({
        title: `Ukryć szablon ${t.name}?`,
        message: t.stores > 0
          ? `Nowe sklepy nie będą mogły go wybrać. Sklepy, które go używają (${this.stores(t.stores)}), zachowają go i mogą go dalej edytować.`
          : 'Nowe sklepy nie będą mogły go wybrać w galerii ani w kreatorze sklepu.',
        confirmLabel: 'Ukryj',
      });
      if (!ok) return;
    }
    this.saving.set(t.code);
    this.api.setTemplateAvailable(t.code, !t.available).subscribe({
      next: (items) => {
        this.saving.set(null);
        this.list.set(items);
        this.toast.success(t.available ? `Ukryto szablon ${t.name}.` : `Szablon ${t.name} znów jest dostępny.`);
      },
      error: (e) => {
        this.saving.set(null);
        this.toast.error(ApiError.from(e).message);
      },
    });
  }
}
