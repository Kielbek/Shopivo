import { ChangeDetectionStrategy, Component, computed, effect, inject, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, FaqItem, FaqSuggestion, StoresApi } from '@shopivo/api-client';
import {
  AlertComponent, ButtonComponent, CardComponent, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent, MenuComponent, MenuItemComponent,
  ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

interface Draft { id: string | null; topic: string; question: string; answer: string; visible: boolean }

/**
 * The store's FAQ (/faq): a switch like the blog's, the page title and intro, questions grouped by topic with order and
 * visibility, and ready questions to start from. Answers are plain text; an empty line starts a new paragraph.
 */
@Component({
  selector: 'sv-faq-manager',
  imports: [FormsModule, LucideDynamicIcon, CardComponent, ButtonComponent, AlertComponent, LoadingComponent, EmptyStateComponent, FieldComponent, DialogComponent,
    MenuComponent, MenuItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-card class="mt-6">
      <div class="flex items-start gap-4">
        <span class="flex size-10 shrink-0 items-center justify-center rounded-[10px]"
          [class]="on() ? 'bg-primary-soft text-primary-strong' : 'bg-canvas text-ink-muted ring-1 ring-line'">
          <svg [lucideIcon]="icons.question" [size]="18" />
        </span>
        <div class="min-w-0 flex-1">
          <div class="flex flex-wrap items-center gap-2">
            <h2 id="faq-switch-label" class="text-[14px] font-semibold text-ink">FAQ w sklepie</h2>
            @if (settings.value()) {
              <span class="rounded-full px-2 py-0.5 text-[11.5px] font-medium"
                [class]="on() ? 'bg-success-soft text-success-ink' : 'bg-chip text-ink-soft'">{{ on() ? 'Włączone' : 'Wyłączone' }}</span>
            }
          </div>
          <p class="mt-0.5 text-[13px] text-ink-soft">
            @if (empty()) {
              Nie ma jeszcze widocznych pytań, więc sklep nie pokazuje strony /faq. Dodaj pierwsze pytanie poniżej, wtedy włączysz FAQ.
            } @else if (on()) {
              Klienci widzą pytania pod adresem /faq, w wyglądzie Twojego szablonu, z wyszukiwarką i podziałem na tematy.
              Google dostaje je jako dane strukturalne FAQ, a strona trafia do mapy strony.
            } @else {
              Pytania zostają w panelu, ale sklep nie pokazuje strony /faq, a linki do niej znikają z menu i stopki.
            }
          </p>
          @if (on() && storeUrl(); as url) {
            <a class="sv-link mt-1.5 inline-flex items-center gap-1.5 text-[13px]" [href]="url + '/faq'" target="_blank" rel="noopener">
              <svg [lucideIcon]="icons.external" [size]="14" />Zobacz FAQ w sklepie</a>
          }
        </div>
        @if (settings.value()) {
          <input type="checkbox" role="switch" class="sv-switch mt-1 shrink-0" aria-labelledby="faq-switch-label"
            [attr.title]="empty() ? 'Najpierw dodaj widoczne pytanie' : null"
            [checked]="on()" [disabled]="!canWrite || savingSettings() || empty()" (change)="toggle($any($event.target).checked)" />
        }
      </div>

      @if (settings.value() && on()) {
        <form class="mt-5 grid gap-3 border-t border-line pt-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_auto] md:items-end" (ngSubmit)="saveTexts()">
          <sv-field label="Tytuł strony" for="faq-title" [optional]="true">
            <input id="faq-title" name="title" class="sv-input" maxlength="80" placeholder="Najczęstsze pytania" [disabled]="!canWrite" [(ngModel)]="title" />
          </sv-field>
          <sv-field label="Krótki wstęp" for="faq-intro" [optional]="true">
            <input id="faq-intro" name="intro" class="sv-input" maxlength="300" placeholder="np. Wszystko o zamówieniach, dostawie i zwrotach." [disabled]="!canWrite" [(ngModel)]="intro" />
          </sv-field>
          @if (canWrite) {<button sv-button variant="secondary" type="submit" [disabled]="!textsChanged()" [loading]="savingSettings()">Zapisz</button>}
        </form>
      }
    </sv-card>

    <sv-card class="mt-4" [flush]="true">
      <div class="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 class="text-[15px] font-semibold text-ink">Pytania i odpowiedzi</h2>
          <p class="mt-0.5 text-[13px] text-ink-soft">
            @if (items.value()?.length) {{{ count(items.value()!.length) }} · {{ topics().length }} {{ topics().length === 1 ? 'temat' : topics().length < 5 ? 'tematy' : 'tematów' }}}
            @else {Pytania grupujemy w sklepie według tematu, w kolejności z tej listy.}
          </p>
        </div>
        @if (canWrite) {
          <div class="flex flex-wrap gap-2">
            <button sv-button variant="secondary" type="button" (click)="openSuggestions()"><svg [lucideIcon]="icons.sparkles" />Gotowe pytania</button>
            <button sv-button type="button" (click)="edit(null)"><svg [lucideIcon]="icons.plus" />Dodaj pytanie</button>
          </div>
        }
      </div>
      <div class="border-t border-line"></div>

      @if (items.isLoading() && !items.value()) {
        <sv-loading />
      } @else if (items.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać pytań. Odśwież stronę.</sv-alert></div>
      } @else if (!items.value()?.length) {
        <sv-empty-state icon="question" illustration="pages" title="Brak pytań"
          description="Zacznij od gotowych pytań o zamówienia, dostawę, płatności i zwroty — każde możesz potem zmienić pod swój sklep.">
          @if (canWrite) {
            <button sv-button type="button" (click)="openSuggestions()"><svg [lucideIcon]="icons.sparkles" />Wybierz z gotowych</button>
            <button sv-button variant="secondary" type="button" (click)="edit(null)">Napisz własne</button>
          }
        </sv-empty-state>
      } @else {
        @for (g of groups(); track g.topic) {
          <section [attr.aria-label]="g.topic">
            <h3 class="border-b border-line bg-canvas px-5 py-2 text-[12px] font-medium uppercase tracking-wide text-ink-muted">{{ g.topic }}</h3>
            <ul>
              @for (q of g.items; track q.id) {
                <li class="flex items-start gap-3 border-b border-line px-5 py-3 last:border-b-0" [class.opacity-60]="!q.visible">
                  @if (canWrite) {
                    <div class="-ml-2 flex shrink-0 flex-col">
                      <button type="button" class="rounded p-0.5 text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-30" [disabled]="busy() || isFirst(q)"
                        [attr.aria-label]="'Przesuń wyżej: ' + q.question" (click)="move(q, -1)"><svg [lucideIcon]="icons.chevronUp" [size]="15" /></button>
                      <button type="button" class="rounded p-0.5 text-ink-muted hover:bg-hover hover:text-ink disabled:opacity-30" [disabled]="busy() || isLast(q)"
                        [attr.aria-label]="'Przesuń niżej: ' + q.question" (click)="move(q, 1)"><svg [lucideIcon]="icons.chevronDown" [size]="15" /></button>
                    </div>
                  }
                  <div class="min-w-0 flex-1">
                    <button type="button" class="text-left text-[13.5px] font-medium text-ink hover:underline" (click)="edit(q)">{{ q.question }}</button>
                    <p class="mt-0.5 line-clamp-2 text-[12.5px] text-ink-muted">{{ q.answer }}</p>
                  </div>
                  <label class="flex shrink-0 items-center gap-2 pt-0.5 text-[12.5px] text-ink-soft">
                    <span class="hidden sm:inline">{{ q.visible ? 'Widoczne' : 'Ukryte' }}</span>
                    <input type="checkbox" role="switch" class="sv-switch" [attr.aria-label]="'Widoczne w sklepie: ' + q.question"
                      [checked]="q.visible" [disabled]="!canWrite || busy()" (change)="setVisible(q, $any($event.target).checked)" />
                  </label>
                  @if (canWrite) {
                    <sv-menu floating [label]="'Akcje: ' + q.question" triggerClass="size-8 justify-center rounded-full text-ink-soft hover:bg-hover hover:text-ink">
                      <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                      <button sv-menu-item type="button" (click)="edit(q)"><svg [lucideIcon]="icons.pencil" />Edytuj</button>
                      <button sv-menu-item type="button" class="!text-danger-ink" (click)="deleting.set(q)"><svg [lucideIcon]="icons.trash" />Usuń</button>
                    </sv-menu>
                  }
                </li>
              }
            </ul>
          </section>
        }
      }
    </sv-card>

    <!-- add / edit -->
    <sv-dialog [heading]="draft()?.id ? 'Edytuj pytanie' : 'Nowe pytanie'" [open]="!!draft()" [width]="560" (closed)="draft.set(null)">
      @if (draft(); as d) {
        <form id="faq-form" class="grid gap-3" (ngSubmit)="save()">
          <sv-field label="Temat" for="faq-topic" hint="Pytania o tym samym temacie są w sklepie razem, np. Dostawa albo Zwroty.">
            <input id="faq-topic" name="topic" class="sv-input" maxlength="60" list="faq-topics" required [(ngModel)]="d.topic" />
            <datalist id="faq-topics">@for (t of topicOptions(); track t) {<option [value]="t"></option>}</datalist>
          </sv-field>
          <sv-field label="Pytanie" for="faq-question">
            <input id="faq-question" name="question" class="sv-input" maxlength="200" required placeholder="np. Ile trwa dostawa?" [(ngModel)]="d.question" />
          </sv-field>
          <sv-field label="Odpowiedź" for="faq-answer" hint="Pusta linia zaczyna nowy akapit.">
            <textarea id="faq-answer" name="answer" class="sv-input !h-[150px] py-2" maxlength="4000" required [(ngModel)]="d.answer"></textarea>
          </sv-field>
          <label class="flex items-center gap-2 text-[13px] text-ink">
            <input type="checkbox" class="sv-checkbox" name="visible" [(ngModel)]="d.visible" />Pokaż w sklepie
          </label>
          @if (formError(); as e) {<sv-alert tone="error">{{ e }}</sv-alert>}
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="draft.set(null)">Anuluj</button>
        <button sv-button type="submit" form="faq-form" [loading]="busy()">{{ draft()?.id ? 'Zapisz' : 'Dodaj' }}</button>
      </ng-container>
    </sv-dialog>

    <!-- ready questions -->
    <sv-dialog heading="Gotowe pytania" [open]="picking()" [width]="640" (closed)="picking.set(false)">
      <p class="text-[13px] text-ink-soft">Zaznacz pytania, które pasują do Twojego sklepu. Po dodaniu przeczytaj odpowiedzi i dopasuj je do swoich zasad — na przykład czasów wysyłki.</p>
      @if (suggestions.isLoading() && !suggestions.value()) {
        <sv-loading />
      } @else if (suggestions.value(); as list) {
        <div class="mt-3 flex items-center justify-between text-[13px]">
          <span class="text-ink-muted">Zaznaczone: {{ picked().size }}</span>
          <button type="button" class="sv-link" (click)="pickAll(list)">{{ allPicked(list) ? 'Odznacz wszystkie' : 'Zaznacz wszystkie nowe' }}</button>
        </div>
        <div class="mt-2 max-h-[52vh] overflow-y-auto rounded-[10px] border border-line">
          @for (g of suggestionGroups(); track g.topic) {
            <p class="border-b border-line bg-canvas px-4 py-1.5 text-[12px] font-medium uppercase tracking-wide text-ink-muted">{{ g.topic }}</p>
            @for (s of g.items; track s.index) {
              <label class="flex cursor-pointer items-start gap-3 border-b border-line px-4 py-2.5 last:border-b-0 hover:bg-hover" [class.opacity-55]="s.added">
                <input type="checkbox" class="sv-checkbox mt-0.5" [checked]="s.added || picked().has(s.index)" [disabled]="s.added" (change)="togglePick(s.index)" />
                <span class="min-w-0">
                  <span class="block text-[13px] font-medium text-ink">{{ s.question }}@if (s.added) {<span class="ml-1.5 text-[12px] font-normal text-ink-muted">· już dodane</span>}</span>
                  <span class="mt-0.5 line-clamp-2 block text-[12.5px] text-ink-muted">{{ s.answer }}</span>
                </span>
              </label>
            }
          }
        </div>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="picking.set(false)">Anuluj</button>
        <button sv-button type="button" [disabled]="!picked().size" [loading]="busy()" (click)="addPicked()">Dodaj {{ picked().size ? '(' + picked().size + ')' : '' }}</button>
      </ng-container>
    </sv-dialog>

    <sv-dialog heading="Usunąć pytanie?" [open]="!!deleting()" (closed)="deleting.set(null)">
      „{{ deleting()?.question }}” zniknie z FAQ. Jeśli chcesz je tylko schować, wyłącz przełącznik „Widoczne”.
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="deleting.set(null)">Anuluj</button>
        <button sv-button variant="danger" type="button" [loading]="busy()" (click)="remove()">Usuń</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class FaqManagerComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly stores = inject(StoresApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('CONTENT_WRITE');

  protected readonly settings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faqSettings(params) });
  protected readonly items = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faq(params) });
  protected readonly suggestions = rxResource({ params: () => (this.picking() ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.faqSuggestions(params) });
  private readonly config = rxResource({ stream: () => this.stores.config() });

  protected readonly visibleCount = computed(() => (this.items.value() ?? []).filter((i) => i.visible).length);
  /** No visible question: the store has no FAQ page and the switch stays off until the first one. */
  protected readonly empty = computed(() => this.items.hasValue() && this.visibleCount() === 0);
  protected readonly on = computed(() => (this.settings.value()?.enabled ?? true) && !this.empty());
  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    return host && this.ctx.store()?.status === 'PUBLISHED' ? (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host).replace(/\/+$/, '') : null;
  });

  protected readonly savingSettings = signal(false);
  protected readonly busy = signal(false);
  protected title = '';
  protected intro = '';
  private readonly texts = signal({ title: '', intro: '' });
  protected readonly draft = signal<Draft | null>(null);
  protected readonly formError = signal<string | null>(null);
  protected readonly deleting = signal<FaqItem | null>(null);
  protected readonly picking = signal(false);
  protected readonly picked = signal<ReadonlySet<number>>(new Set());

  constructor() {
    effect(() => {
      const s = this.settings.value();
      untracked(() => {
        if (!s) return;
        this.title = s.title ?? '';
        this.intro = s.intro ?? '';
        this.texts.set({ title: this.title, intro: this.intro });
      });
    });
  }

  /** Topics in the order of their first question — the order the store shows them in. */
  protected readonly groups = computed(() => {
    const map = new Map<string, FaqItem[]>();
    for (const i of this.items.value() ?? []) map.set(i.topic, [...(map.get(i.topic) ?? []), i]);
    return [...map].map(([topic, items]) => ({ topic, items }));
  });
  protected readonly topics = computed(() => this.groups().map((g) => g.topic));
  protected readonly topicOptions = computed(() => [...new Set([...this.topics(), 'Zamówienia', 'Dostawa', 'Płatności', 'Zwroty i reklamacje', 'Konto', 'Produkty'])]);

  private readonly addedQuestions = computed(() => new Set((this.items.value() ?? []).map((i) => i.question.trim().toLowerCase())));
  protected readonly suggestionGroups = computed(() => {
    const map = new Map<string, { index: number; question: string; answer: string; added: boolean }[]>();
    (this.suggestions.value() ?? []).forEach((s, index) =>
      map.set(s.topic, [...(map.get(s.topic) ?? []), { index, question: s.question, answer: s.answer, added: this.addedQuestions().has(s.question.trim().toLowerCase()) }]));
    return [...map].map(([topic, items]) => ({ topic, items }));
  });

  protected count(n: number): string {
    return n === 1 ? '1 pytanie' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} pytania` : `${n} pytań`;
  }
  protected textsChanged(): boolean {
    const t = this.texts();
    return this.title.trim() !== t.title.trim() || this.intro.trim() !== t.intro.trim();
  }

  // ------------------------------------------------------------------------------------------------ settings

  protected async toggle(enabled: boolean): Promise<void> {
    await this.saveSettings({ enabled }, enabled ? 'FAQ jest widoczne w sklepie.' : 'FAQ jest ukryte w sklepie. Pytania zostały w panelu.');
  }
  protected async saveTexts(): Promise<void> {
    await this.saveSettings({}, 'Zapisano.');
  }
  private async saveSettings(change: { enabled?: boolean }, message: string): Promise<void> {
    const s = this.settings.value();
    if (!s) return;
    this.savingSettings.set(true);
    try {
      const saved = await firstValueFrom(this.api.saveFaqSettings(this.ctx.tenantId(), {
        enabled: change.enabled ?? s.enabled, title: this.title.trim() || null, intro: this.intro.trim() || null,
      }));
      this.settings.set(saved);
      this.toast.success(message);
    } catch (e) {
      this.settings.reload();
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.savingSettings.set(false);
    }
  }

  // ------------------------------------------------------------------------------------------------ questions

  protected edit(q: FaqItem | null): void {
    this.formError.set(null);
    this.draft.set(q ? { id: q.id, topic: q.topic, question: q.question, answer: q.answer, visible: q.visible }
      : { id: null, topic: this.topics().at(-1) ?? '', question: '', answer: '', visible: true });
  }

  protected async save(): Promise<void> {
    const d = this.draft();
    if (!d) return;
    const input = { topic: d.topic.trim(), question: d.question.trim(), answer: d.answer.trim(), visible: d.visible };
    if (!input.topic || !input.question || !input.answer) {
      this.formError.set('Uzupełnij temat, pytanie i odpowiedź.');
      return;
    }
    await this.run(async () => {
      const t = this.ctx.tenantId();
      await firstValueFrom(d.id ? this.api.updateFaq(t, d.id, input) : this.api.createFaq(t, input));
      this.draft.set(null);
      this.items.reload();
      this.toast.success(d.id ? 'Zapisano pytanie.' : 'Dodano pytanie.');
    }, (m) => this.formError.set(m));
  }

  protected async setVisible(q: FaqItem, visible: boolean): Promise<void> {
    await this.run(async () => {
      const saved = await firstValueFrom(this.api.updateFaq(this.ctx.tenantId(), q.id, { topic: q.topic, question: q.question, answer: q.answer, visible }));
      this.items.update((list) => list?.map((i) => (i.id === saved.id ? saved : i)));
    });
  }

  protected async remove(): Promise<void> {
    const q = this.deleting();
    if (!q) return;
    await this.run(async () => {
      await firstValueFrom(this.api.deleteFaq(this.ctx.tenantId(), q.id));
      this.deleting.set(null);
      this.items.reload();
      this.toast.success('Usunięto pytanie.');
    });
  }

  /** Within its topic: the store groups questions by topic, so moving past a topic's edge changes nothing visible. */
  protected isFirst(q: FaqItem): boolean {
    return this.groups().find((g) => g.topic === q.topic)?.items[0]?.id === q.id;
  }
  protected isLast(q: FaqItem): boolean {
    return this.groups().find((g) => g.topic === q.topic)?.items.at(-1)?.id === q.id;
  }
  protected async move(q: FaqItem, by: -1 | 1): Promise<void> {
    const ordered = this.groups().flatMap((g) => g.items);
    const group = this.groups().find((g) => g.topic === q.topic)!.items;
    const other = group[group.findIndex((i) => i.id === q.id) + by];
    if (!other) return;
    const a = ordered.findIndex((i) => i.id === q.id), b = ordered.findIndex((i) => i.id === other.id);
    [ordered[a], ordered[b]] = [ordered[b], ordered[a]];
    this.items.set(ordered);
    await this.run(async () => this.items.set(await firstValueFrom(this.api.reorderFaq(this.ctx.tenantId(), ordered.map((i) => i.id)))),
      (m) => { this.items.reload(); this.toast.error(m); });
  }

  // ------------------------------------------------------------------------------------------------ ready questions

  protected openSuggestions(): void {
    this.picked.set(new Set());
    this.picking.set(true);
  }
  protected togglePick(index: number): void {
    const next = new Set(this.picked());
    if (!next.delete(index)) next.add(index);
    this.picked.set(next);
  }
  private fresh(list: FaqSuggestion[]): number[] {
    return list.map((s, i) => (this.addedQuestions().has(s.question.trim().toLowerCase()) ? -1 : i)).filter((i) => i >= 0);
  }
  protected allPicked(list: FaqSuggestion[]): boolean {
    const f = this.fresh(list);
    return f.length > 0 && f.every((i) => this.picked().has(i));
  }
  protected pickAll(list: FaqSuggestion[]): void {
    this.picked.set(this.allPicked(list) ? new Set() : new Set(this.fresh(list)));
  }
  protected async addPicked(): Promise<void> {
    const indexes = [...this.picked()].sort((a, b) => a - b);
    await this.run(async () => {
      this.items.set(await firstValueFrom(this.api.addFaqSuggestions(this.ctx.tenantId(), indexes)));
      this.picking.set(false);
      this.toast.success(`Dodano ${this.count(indexes.length)}. Sprawdź odpowiedzi i dopasuj je do swojego sklepu.`);
    });
  }

  private async run(work: () => Promise<void>, onError: (message: string) => void = (m) => this.toast.error(m)): Promise<void> {
    this.busy.set(true);
    try {
      await work();
    } catch (e) {
      onError(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
