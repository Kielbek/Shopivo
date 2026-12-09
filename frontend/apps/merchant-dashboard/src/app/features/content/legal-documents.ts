import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { LegalKey, LegalStatus } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, InfoTipComponent, LoadingComponent, ToastService, icons, plural } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/**
 * Legal documents as list rows (status and what is still missing). A row opens the document's own editor, where its
 * preview, data and template live; a document that does not exist yet is created from the template first.
 */
@Component({
  selector: 'sv-legal-documents',
  imports: [RouterLink, LucideDynamicIcon, AlertComponent, ButtonComponent, InfoTipComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lg-dot { width: 7px; height: 7px; border-radius: 50%; flex: none; }
    .lg-ico { display: grid; place-items: center; width: 30px; height: 30px; border-radius: 8px; border: 1px solid var(--color-line); color: #5b616b; flex: none; }
  `,
  template: `
    <section class="mt-6" aria-labelledby="legal-heading">
      <div class="flex flex-wrap items-end gap-3">
        <div class="min-w-0 flex-1">
          <h2 id="legal-heading" class="flex items-center gap-1 text-[15px] font-semibold text-ink">Dokumenty prawne
            <sv-info-tip title="Dlaczego to ważne?" label="Dlaczego dokumenty prawne są ważne?"
              text="Sklep internetowy w Polsce musi mieć regulamin i politykę prywatności (prawa konsumenta, RODO). Wzory wypełniamy Twoimi danymi — przeczytaj je i dostosuj, najlepiej z prawnikiem. Każda opublikowana wersja jest zapisywana, a zamówienie pamięta, którą wersję zaakceptował klient." /></h2>
          <p class="mt-0.5 text-[13px] text-ink-soft">Regulamin i polityka prywatności są wymagane, aby opublikować sklep.</p>
        </div>
        @if (docs().length) {<span class="text-[12.5px] text-ink-muted tabular-nums">Gotowe: {{ ready() }} z {{ docs().length }}</span>}
      </div>
      <div class="sv-card mt-3 overflow-hidden">
      @if (legal.isLoading() && !legal.hasValue()) {
        <sv-loading variant="list" />
      } @else if (legal.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać dokumentów.</sv-alert></div>
      } @else {
        <ul>
          @for (l of docs(); track l.key) {
            <li class="relative flex flex-wrap items-center gap-3 border-b border-line px-5 py-3 last:border-b-0" [class.hover:bg-hover]="!!l.entry">
              <span class="lg-ico"><svg [lucideIcon]="icons.legal" [size]="15" /></span>
              <div class="min-w-0 flex-1">
                <p class="flex items-center gap-2">
                  @if (l.entry) {
                    <a [routerLink]="[l.entry.id]" class="text-[13.5px] font-medium text-ink after:absolute after:inset-0">{{ l.title }}</a>
                  } @else {<span class="text-[13.5px] font-medium text-ink">{{ l.title }}</span>}
                  @if (l.requiredForPublish) {<span class="text-[11.5px] text-ink-muted">wymagany</span>}
                </p>
                <p class="mt-0.5 truncate text-[12.5px] text-ink-muted">
                  @if (!l.entry) {Wzór uzupełnimy danymi Twojej firmy}
                  @else {{{ l.entry.path }}}
                </p>
              </div>
              @if (!l.entry) {
                @if (canWrite) {
                  <button sv-button variant="secondary" size="sm" class="relative z-[1]" [loading]="creating() === l.key" (click)="create(l.key)">Utwórz ze wzoru</button>
                } @else {<span class="text-[12.5px] text-ink-muted">Nie utworzono</span>}
              } @else {
                <span class="flex items-center gap-2 whitespace-nowrap text-[12.5px] text-ink-soft">
                  <span class="lg-dot" [style.background]="dot(l)"></span>{{ state(l) }}
                </span>
                <svg [lucideIcon]="icons.chevronRight" [size]="16" class="text-ink-muted" aria-hidden="true" />
              }
            </li>
          }
        </ul>
      }
      </div>
    </section>
  `,
})
export class LegalDocumentsComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');
  protected readonly legal = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.legal(params) });
  protected readonly creating = signal<LegalKey | null>(null);
  protected readonly docs = computed<LegalStatus[]>(() => (this.legal.hasValue() ? this.legal.value() : []));
  protected readonly ready = computed(() => this.docs().filter((d) => d.entry?.status === 'PUBLISHED' && !d.missing.length).length);

  protected state(l: LegalStatus): string {
    if (l.missing.length) return `Brakuje: ${plural(l.missing.length, 'informacja', 'informacje', 'informacji')}`;
    return l.entry?.status === 'PUBLISHED' ? 'Opublikowany' : 'Szkic';
  }

  protected dot(l: LegalStatus): string {
    if (l.missing.length) return '#d97706';
    return l.entry?.status === 'PUBLISHED' ? '#16a34a' : '#a3a3a3';
  }

  protected async create(key: LegalKey): Promise<void> {
    this.creating.set(key);
    try {
      const entry = await firstValueFrom(this.api.createLegal(this.ctx.tenantId(), key));
      await this.router.navigate(['/sklep', this.ctx.tenantId(), 'tresci', entry.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.creating.set(null);
    }
  }
}
