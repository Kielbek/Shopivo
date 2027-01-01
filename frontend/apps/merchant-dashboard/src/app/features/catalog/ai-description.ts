import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { AiCredits, ApiError, CatalogApi, DescriptionBrief } from '@shopivo/api-client';
import { ButtonComponent, DialogComponent, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

function formatDate(iso: string): string {
  return new Intl.DateTimeFormat('pl-PL', { day: 'numeric', month: 'long' }).format(new Date(iso));
}

/** One fact per line, blank lines dropped, at most 40. */
export function factLines(text: string): string[] {
  return text.split('\n').map((l) => l.replace(/^\s*[-•*]\s*/, '').trim()).filter((l) => l.length > 0).slice(0, 40);
}

/**
 * "Napisz opis z AI": the merchant lists the facts, picks a tone and length, sees the draft and decides whether to put
 * it in the editor. Hidden when the platform has no AI key. The draft is only text in the editor until the product is saved.
 */
@Component({
  selector: 'sv-ai-description',
  imports: [FormsModule, RouterLink, ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (status.value()?.descriptions) {
      <button sv-button variant="ghost" size="sm" type="button" [disabled]="disabled()" (click)="openDialog()">✦ Napisz opis z AI</button>

      <sv-dialog heading="Opis z pomocą AI" [open]="open()" (closed)="open.set(false)">
        @if (blocked(); as b) {
          <p class="text-[13px] text-ink-soft">{{ b }}</p>
          <a class="mt-3 inline-block text-[13px] font-medium text-primary hover:underline" [routerLink]="['/sklep', ctx.tenantId(), 'subskrypcja']" (click)="open.set(false)">Zobacz plany</a>
        } @else if (draft(); as d) {
          <p class="text-[13px] text-ink-muted">Sprawdź tekst przed wstawieniem — AI może się mylić. Możesz go potem dowolnie poprawić.</p>
          <div class="mt-3 max-h-[46vh] overflow-auto whitespace-pre-line rounded-[10px] border border-line bg-canvas px-4 py-3 text-[13.5px] leading-relaxed text-ink">{{ d }}</div>
        } @else {
          <p class="text-[13px] text-ink-soft">Wpisz to, co wiesz o produkcie. AI napisze opis tylko na podstawie tych informacji — nie doda parametrów, których nie podasz.</p>
          <label class="sv-label mt-4" for="ai-facts">Cechy i parametry <span class="font-normal text-ink-muted">(jedna w linii)</span></label>
          <textarea id="ai-facts" name="facts" rows="5" maxlength="6000" class="sv-input mt-1.5 w-full" placeholder="np. bawełna organiczna 100%&#10;krój regularny&#10;pranie w 30°C"
            [ngModel]="facts()" (ngModelChange)="facts.set($event)"></textarea>
          <label class="sv-label mt-3" for="ai-notes">Dla kogo, do czego <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
          <input id="ai-notes" name="notes" maxlength="500" class="sv-input mt-1.5 w-full" [ngModel]="notes()" (ngModelChange)="notes.set($event)" />
          <div class="mt-3 grid gap-3 sm:grid-cols-2">
            <label class="sv-label">Ton
              <select name="tone" class="sv-input mt-1.5 w-full" [ngModel]="tone()" (ngModelChange)="tone.set($event)">
                <option value="PROFESSIONAL">Rzeczowy</option><option value="FRIENDLY">Przyjazny</option><option value="PREMIUM">Elegancki</option>
              </select></label>
            <label class="sv-label">Długość
              <select name="length" class="sv-input mt-1.5 w-full" [ngModel]="length()" (ngModelChange)="length.set($event)">
                <option value="SHORT">Krótki</option><option value="MEDIUM">Średni</option><option value="LONG">Długi</option>
              </select></label>
          </div>
          <p class="mt-3 text-[12px] text-ink-muted">Do AI trafiają tylko dane produktu (nazwa, kategoria, marka i to, co tu wpiszesz).</p>
          @if (creditsLine(); as line) {<p class="mt-1 text-[12px] text-ink-muted">{{ line }}</p>}
        }
        @if (error(); as e) {<p class="sv-error-text mt-2" role="alert">{{ e }}</p>}
        <ng-container dialog-actions>
          @if (blocked()) {
            <button sv-button variant="secondary" type="button" (click)="open.set(false)">Zamknij</button>
          } @else if (draft()) {
            <button sv-button variant="secondary" type="button" [loading]="busy()" [disabled]="noCreditsLeft()" (click)="generate()">Napisz jeszcze raz</button>
            <button sv-button type="button" (click)="insert()">{{ hasText() ? 'Zastąp obecny opis' : 'Wstaw opis' }}</button>
          } @else {
            <button sv-button variant="secondary" type="button" (click)="open.set(false)">Anuluj</button>
            <button sv-button type="button" [loading]="busy()" [disabled]="!name().trim()" (click)="generate()">Napisz opis</button>
          }
        </ng-container>
      </sv-dialog>
    }
  `,
})
export class AiDescriptionComponent {
  readonly name = input('');
  readonly category = input<string | null>(null);
  readonly brand = input<string | null>(null);
  /** Facts the editor already knows (variant options), prefilled into the list. */
  readonly knownFacts = input<string[]>([]);
  readonly hasText = input(false);
  readonly disabled = input(false);
  readonly generated = output<string>();

  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  protected readonly status = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.aiStatus(params) });
  protected readonly open = signal(false);
  protected readonly busy = signal(false);
  protected readonly facts = signal('');
  protected readonly notes = signal('');
  protected readonly tone = signal<DescriptionBrief['tone']>('PROFESSIONAL');
  protected readonly length = signal<DescriptionBrief['length']>('MEDIUM');
  protected readonly draft = signal<string | null>(null);
  protected readonly error = signal<string | null>(null);
  private readonly creditsNow = signal<AiCredits | null>(null);
  /** Latest known credits: from the status, then updated locally after each draft. */
  protected readonly credits = computed(() => this.creditsNow() ?? this.status.value()?.credits ?? null);
  protected readonly noCreditsLeft = computed(() => { const c = this.credits(); return !!c && c.limit > 0 && c.remaining <= 0; });
  /** Why a draft cannot be written at all (AI not in the plan or the month's credits used up). */
  protected readonly blocked = computed(() => {
    const c = this.credits();
    if (!c) return null;
    if (c.limit === 0) return 'Opisy z AI nie są dostępne w Twoim planie. Możesz je włączyć, wybierając wyższy plan.';
    if (this.noCreditsLeft() && !this.draft()) {
      return `Wykorzystano wszystkie opisy z AI na ten miesiąc (${c.limit}). Kolejne będą dostępne od ${formatDate(c.resetsAt)}.`;
    }
    return null;
  });
  protected readonly creditsLine = computed(() => {
    const c = this.credits();
    if (!c || c.limit < 0) return null;
    return `W tym miesiącu zostało ${c.remaining} z ${c.limit} opisów z AI. Jeden opis to jeden kredyt.`;
  });
  protected readonly brief = computed<DescriptionBrief>(() => ({
    name: this.name().trim(), category: this.category(), brand: this.brand(), facts: factLines(this.facts()),
    notes: this.notes().trim() || null, tone: this.tone(), length: this.length(),
  }));

  protected openDialog(): void {
    if (!this.facts().trim()) this.facts.set(this.knownFacts().join('\n'));
    this.draft.set(null);
    this.error.set(null);
    this.open.set(true);
  }

  protected async generate(): Promise<void> {
    this.busy.set(true);
    this.error.set(null);
    try {
      const res = await firstValueFrom(this.api.descriptionDraft(this.ctx.tenantId(), this.brief()));
      this.draft.set(res.description);
      const c = this.credits();
      if (c && c.limit > 0) this.creditsNow.set({ ...c, used: c.used + 1, remaining: Math.max(0, c.remaining - 1) });
    } catch (e) {
      this.error.set(e instanceof ApiError ? e.message : 'Nie udało się przygotować opisu.');
    } finally {
      this.busy.set(false);
    }
  }

  protected insert(): void {
    const d = this.draft();
    if (d) this.generated.emit(d);
    this.open.set(false);
  }
}
