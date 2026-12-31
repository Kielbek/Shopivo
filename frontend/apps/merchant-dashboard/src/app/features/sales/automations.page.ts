import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import {
  ApiError, AutomationAction, AutomationActionType, AutomationCondition, AutomationConditionType, AutomationRule, AutomationRuleInput,
  AutomationTrigger, AutomationsApi, CatalogApi,
} from '@shopivo/api-client';
import { OrderPaymentMethod, PAYMENT_METHOD_LABELS } from '@shopivo/shared-models';
import {
  AlertComponent, ButtonComponent, CardComponent, DatePipe, DialogComponent, EmptyStateComponent, FieldComponent, LoadingComponent,
  PageHeaderComponent, ToastService, formatMoney, icons, plural, rxResource,
} from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { SectionTabsComponent } from '../store/section-tabs';
import { StoreContext } from '../store/store-context';

const TRIGGERS: Record<AutomationTrigger, string> = {
  ORDER_PLACED: 'Zamówienie zostało złożone',
  ORDER_PAID: 'Zamówienie zostało opłacone',
};
const CONDITIONS: Record<AutomationConditionType, string> = {
  ORDER_TOTAL_AT_LEAST: 'Kwota zamówienia od',
  ORDER_TOTAL_BELOW: 'Kwota zamówienia poniżej',
  CUSTOMER_ORDER_COUNT_AT_LEAST: 'Liczba zamówień klienta od',
  CUSTOMER_FIRST_ORDER: 'To pierwsze zamówienie klienta',
  PAYMENT_METHOD: 'Sposób płatności',
  CONTAINS_PRODUCT: 'Zamówienie zawiera produkt',
};
const ACTIONS: Record<AutomationActionType, string> = {
  TAG_CUSTOMER: 'Dodaj tag klientowi',
  NOTIFY_TEAM: 'Wyślij e-mail do zespołu',
  ORDER_NOTE: 'Dodaj notatkę do zamówienia',
  MARK_PROCESSING: 'Przyjmij zamówienie do realizacji',
};
const PAYMENTS = Object.entries(PAYMENT_METHOD_LABELS) as [OrderPaymentMethod, string][];

/** A rule as the form edits it: amounts as typed text in złoty. */
interface ConditionForm { type: AutomationConditionType; amount: string; count: number | null; paymentMethod: string; productId: string | null; productName: string | null; }
interface ActionForm { type: AutomationActionType; tag: string; text: string; }
interface RuleForm { id: string | null; version: number; name: string; trigger: AutomationTrigger; conditions: ConditionForm[]; actions: ActionForm[]; }

function condition(type: AutomationConditionType, c: Partial<AutomationCondition> = {}): ConditionForm {
  return {
    type, amount: c.amountMinor ? String(c.amountMinor / 100).replace('.', ',') : '', count: c.count ?? (type === 'CUSTOMER_ORDER_COUNT_AT_LEAST' ? 3 : null),
    paymentMethod: c.paymentMethod ?? 'COD', productId: c.productId ?? null, productName: c.productName ?? null,
  };
}
function action(type: AutomationActionType, a: Partial<AutomationAction> = {}): ActionForm {
  return { type, tag: a.tag ?? '', text: a.text ?? '' };
}

/** Starting points that fill the editor; nothing is saved until the merchant saves. */
const EXAMPLES: { title: string; text: string; form: () => RuleForm }[] = [
  {
    title: 'Duże zamówienie', text: 'Od 500 zł: tag „VIP” dla klienta i e-mail do zespołu',
    form: () => ({ id: null, version: 0, name: 'Duże zamówienie', trigger: 'ORDER_PLACED',
      conditions: [condition('ORDER_TOTAL_AT_LEAST', { amountMinor: 50000 })],
      actions: [action('TAG_CUSTOMER', { tag: 'VIP' }), action('NOTIFY_TEAM', { text: 'Duże zamówienie — sprawdź je i zapakuj starannie.' })] }),
  },
  {
    title: 'Stały klient', text: 'Przy 3. zamówieniu klient dostaje tag „stały klient”',
    form: () => ({ id: null, version: 0, name: 'Stały klient', trigger: 'ORDER_PLACED',
      conditions: [condition('CUSTOMER_ORDER_COUNT_AT_LEAST', { count: 3 })], actions: [action('TAG_CUSTOMER', { tag: 'stały klient' })] }),
  },
  {
    title: 'Opłacone do realizacji', text: 'Po opłaceniu zamówienie od razu przechodzi do „W realizacji”',
    form: () => ({ id: null, version: 0, name: 'Opłacone do realizacji', trigger: 'ORDER_PAID', conditions: [], actions: [action('MARK_PROCESSING')] }),
  },
  {
    title: 'Pierwsze zamówienie', text: 'Notatka przy pierwszym zamówieniu nowego klienta',
    form: () => ({ id: null, version: 0, name: 'Pierwsze zamówienie', trigger: 'ORDER_PLACED',
      conditions: [condition('CUSTOMER_FIRST_ORDER')], actions: [action('ORDER_NOTE', { text: 'Nowy klient — dołóż kartkę z podziękowaniem.' })] }),
  },
];

/** One sentence describing a rule, as the list shows it. */
export function describeRule(r: Pick<AutomationRule, 'trigger' | 'conditions' | 'actions'>): string {
  const when = r.trigger === 'ORDER_PAID' ? 'Gdy zamówienie zostanie opłacone' : 'Gdy zamówienie zostanie złożone';
  const ifs = r.conditions.map((c) => {
    switch (c.type) {
      case 'ORDER_TOTAL_AT_LEAST': return `kwota od ${formatMoney(c.amountMinor ?? 0)}`;
      case 'ORDER_TOTAL_BELOW': return `kwota poniżej ${formatMoney(c.amountMinor ?? 0)}`;
      case 'CUSTOMER_ORDER_COUNT_AT_LEAST': return `to co najmniej ${c.count}. zamówienie klienta`;
      case 'CUSTOMER_FIRST_ORDER': return 'to pierwsze zamówienie klienta';
      case 'PAYMENT_METHOD': return `płatność: ${PAYMENT_METHOD_LABELS[c.paymentMethod as OrderPaymentMethod]?.toLowerCase() ?? c.paymentMethod}`;
      case 'CONTAINS_PRODUCT': return `zawiera „${c.productName ?? 'produkt'}”`;
    }
  });
  const thens = r.actions.map((a) => {
    switch (a.type) {
      case 'TAG_CUSTOMER': return `tag klienta „${a.tag}”`;
      case 'NOTIFY_TEAM': return 'e-mail do zespołu';
      case 'ORDER_NOTE': return 'notatka w zamówieniu';
      case 'MARK_PROCESSING': return 'przyjęcie do realizacji';
    }
  });
  return `${when}${ifs.length ? ', jeśli ' + ifs.join(' i ') : ''} → ${thens.join(', ')}`;
}

@Component({
  selector: 'sv-automations-page',
  imports: [FormsModule, RouterLink, LucideDynamicIcon, PageHeaderComponent, SectionTabsComponent, CardComponent, ButtonComponent, AlertComponent,
    LoadingComponent, EmptyStateComponent, DialogComponent, FieldComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-page-header title="Automatyzacje" description="Reguły, które same wykonują powtarzalne czynności przy zamówieniach.">
      @if (canWrite) {<button sv-button (click)="openNew()"><svg [lucideIcon]="icons.plus" />Nowa reguła</button>}
    </sv-page-header>
    <sv-section-tabs section="zamowienia" />

    <sv-card class="mt-6" [flush]="true">
      @if (rules.isLoading() && !rules.value()) {
        <sv-loading variant="list" />
      } @else if (rules.error()) {
        <div class="p-5"><sv-alert tone="error">Nie udało się wczytać reguł. <button type="button" class="sv-link ml-2" (click)="rules.reload()">Spróbuj ponownie</button></sv-alert></div>
      } @else if (!rules.value()?.length) {
        <sv-empty-state icon="automation" illustration="automations" title="Brak reguł"
          description="Reguła działa sama przy każdym zamówieniu: sprawdza warunki i wykonuje akcje. Każde uruchomienie zobaczysz w historii zamówienia." />
        @if (canWrite) {
          <div class="border-t border-line px-5 py-4">
            <h2 class="text-[13px] font-semibold text-ink">Zacznij od przykładu</h2>
            <ul class="mt-2 grid gap-2 sm:grid-cols-2">
              @for (e of examples; track e.title) {
                <li><button type="button" class="example" (click)="openExample(e.form())">
                  <span class="block font-medium text-ink">{{ e.title }}</span><span class="block text-[12.5px] text-ink-muted">{{ e.text }}</span></button></li>
              }
            </ul>
          </div>
        }
      } @else {
        <ul>
          @for (r of rules.value(); track r.id) {
            <li class="relative flex items-center gap-4 border-b border-line px-5 py-4 last:border-b-0 hover:bg-hover">
              <div class="min-w-0 flex-1">
                <button type="button" class="text-left font-semibold text-ink [overflow-wrap:anywhere] after:absolute after:inset-0 hover:underline" (click)="openRule(r)">{{ r.name }}</button>
                <p class="mt-0.5 text-[13px] text-ink-soft [overflow-wrap:anywhere]">{{ describe(r) }}</p>
                <p class="mt-1 text-[12px] text-ink-muted">
                  @if (r.runCount) {Uruchomiona {{ times(r.runCount) }} · ostatnio <time [attr.datetime]="r.lastRunAt" [title]="r.lastRunAt | svDate">{{ r.lastRunAt | svDate: 'relative' }}</time>}
                  @else {Jeszcze nie uruchomiona}
                  @if (!r.enabled) { · wyłączona}
                </p>
              </div>
              <label class="relative z-[1] flex shrink-0 items-center gap-2 text-[12.5px] text-ink-soft">
                <input type="checkbox" role="switch" class="sv-switch" [checked]="r.enabled" [disabled]="!canWrite || toggling() === r.id"
                  [attr.aria-label]="(r.enabled ? 'Wyłącz regułę ' : 'Włącz regułę ') + r.name" (change)="toggle(r, $any($event.target).checked)" />
                <span class="hidden sm:inline">{{ r.enabled ? 'Włączona' : 'Wyłączona' }}</span>
              </label>
            </li>
          }
        </ul>
      }
    </sv-card>

    <sv-dialog [heading]="form()?.id ? (canWrite ? 'Edytuj regułę' : 'Reguła') : 'Nowa reguła'" [open]="!!form()" [width]="736" (closed)="close()">
      @if (form(); as f) {
        <form id="rule-form" class="space-y-5" (ngSubmit)="save()">
          <fieldset class="flow" [disabled]="!canWrite || saving()">
            <sv-field label="Nazwa reguły" for="rule-name"><input id="rule-name" placeholder="Np. Oznacz duże zamówienia" name="name" class="sv-input" maxlength="80" required [(ngModel)]="f.name" /></sv-field>

            <section aria-labelledby="when-h">
              <div class="stage">
                <h3 id="when-h"><span aria-hidden="true"><svg [lucideIcon]="icons.automation" [size]="17" /></span>Zdarzenie</h3>
              </div>
              <select class="sv-input" name="trigger" aria-label="Kiedy reguła działa" [(ngModel)]="f.trigger">
                @for (t of triggerOptions; track t[0]) {<option [value]="t[0]">{{ t[1] }}</option>}
              </select>
            </section>

            <section aria-labelledby="if-h">
              <div class="stage">
                <h3 id="if-h"><span aria-hidden="true"><svg [lucideIcon]="icons.settings" [size]="17" /></span>Warunki</h3>
                @if (canWrite && f.conditions.length < 5) {<button type="button" sv-button variant="ghost" size="sm" class="add" (click)="f.conditions.push(condition('ORDER_TOTAL_AT_LEAST'))"><svg [lucideIcon]="icons.plus" />Dodaj warunek</button>}
              </div>
              @if (!f.conditions.length) {<p class="text-ink-muted">Reguła obejmie wszystkie zamówienia dla tego zdarzenia.</p>}
              @else {<p class="hint">Wszystkie warunki muszą być spełnione.</p>}
              <ul class="space-y-2">
                @for (c of f.conditions; track $index; let i = $index) {
                  <li class="row">
                    <select class="sv-input" [name]="'ct' + i" [attr.aria-label]="'Warunek ' + (i + 1)" [ngModel]="c.type" (ngModelChange)="f.conditions[i] = condition($event)">
                      @for (o of conditionOptions; track o[0]) {<option [value]="o[0]">{{ o[1] }}</option>}
                    </select>
                    @switch (c.type) {
                      @case ('ORDER_TOTAL_AT_LEAST') {<span class="money"><input class="sv-input" inputmode="decimal" [name]="'ca' + i" aria-label="Kwota w zł" [(ngModel)]="c.amount" /><span>zł</span></span>}
                      @case ('ORDER_TOTAL_BELOW') {<span class="money"><input class="sv-input" inputmode="decimal" [name]="'ca' + i" aria-label="Kwota w zł" [(ngModel)]="c.amount" /><span>zł</span></span>}
                      @case ('CUSTOMER_ORDER_COUNT_AT_LEAST') {<input class="sv-input" title="Łącznie z bieżącym zamówieniem" type="number" min="2" max="1000" [name]="'cc' + i" aria-label="Liczba zamówień" [(ngModel)]="c.count" />}
                      @case ('PAYMENT_METHOD') {
                        <select class="sv-input" [name]="'cp' + i" aria-label="Sposób płatności" [(ngModel)]="c.paymentMethod">
                          @for (p of payments; track p[0]) {<option [value]="p[0]">{{ p[1] }}</option>}
                        </select>
                      }
                      @case ('CONTAINS_PRODUCT') {
                        @if (c.productId) {
                          <span class="flex min-w-0 flex-1 items-center gap-2"><span class="truncate font-medium text-ink">{{ c.productName }}</span>
                            <button type="button" class="sv-link shrink-0" (click)="c.productId = null; c.productName = null; searchRow.set(i)">Zmień</button></span>
                        } @else {
                          <span class="relative min-w-0 flex-1">
                            <input class="sv-input" [name]="'cq' + i" placeholder="Szukaj produktu" aria-label="Szukaj produktu" autocomplete="off"
                              (focus)="searchRow.set(i)" (input)="searchRow.set(i); query.set($any($event.target).value)" />
                            @if (searchRow() === i && query().trim().length > 1) {
                              <ul class="results" role="listbox" aria-label="Produkty">
                                @for (p of found.value()?.items ?? []; track p.id) {
                                  <li><button type="button" role="option" (click)="c.productId = p.id; c.productName = p.name; query.set('')">{{ p.name }}</button></li>
                                } @empty {<li class="px-3 py-2 text-ink-muted">{{ found.isLoading() ? 'Szukam…' : 'Brak produktów' }}</li>}
                              </ul>
                            }
                          </span>
                        }
                      }
                    }
                    <button type="button" class="remove" [attr.aria-label]="'Usuń warunek ' + (i + 1)" (click)="f.conditions.splice(i, 1)"><svg [lucideIcon]="icons.close" [size]="16" /></button>
                  </li>
                }
              </ul>
            </section>

            <section aria-labelledby="then-h">
              <div class="stage">
                <h3 id="then-h"><span aria-hidden="true"><svg [lucideIcon]="icons.arrowRight" [size]="17" /></span>Działania</h3>
                @if (canWrite && f.actions.length < 5) {<button type="button" sv-button variant="ghost" size="sm" class="add" (click)="f.actions.push(action('TAG_CUSTOMER'))"><svg [lucideIcon]="icons.plus" />Dodaj akcję</button>}
              </div>
              <ul class="space-y-2">
                @for (a of f.actions; track $index; let i = $index) {
                  <li class="row">
                    <select class="sv-input" [name]="'at' + i" [attr.aria-label]="'Akcja ' + (i + 1)" [ngModel]="a.type" (ngModelChange)="f.actions[i] = action($event)">
                      @for (o of actionOptions; track o[0]) {<option [value]="o[0]">{{ o[1] }}</option>}
                    </select>
                    @switch (a.type) {
                      @case ('TAG_CUSTOMER') {<input class="sv-input min-w-0 flex-1" maxlength="40" [name]="'ag' + i" placeholder="np. VIP" aria-label="Tag" [(ngModel)]="a.tag" />}
                      @case ('ORDER_NOTE') {<textarea rows="2" class="sv-input" maxlength="500" [name]="'an' + i" placeholder="Treść notatki" aria-label="Treść notatki" [(ngModel)]="a.text"></textarea>}
                      @case ('NOTIFY_TEAM') {<textarea rows="2" class="sv-input" maxlength="500" [name]="'am' + i" placeholder="Wiadomość (opcjonalnie)" aria-label="Wiadomość dla zespołu" [(ngModel)]="a.text"></textarea>}
                      @case ('MARK_PROCESSING') {<span class="flex-1 text-ink-muted">Tylko gdy zamówienie ma status „Nowe”</span>}
                    }
                    @if (f.actions.length > 1) {<button type="button" class="remove" [attr.aria-label]="'Usuń akcję ' + (i + 1)" (click)="f.actions.splice(i, 1)"><svg [lucideIcon]="icons.close" [size]="16" /></button>}
                  </li>
                }
              </ul>
              @if (hasNotify(f)) {<p class="mt-2 text-[12.5px] text-ink-muted">E-mail dostają osoby z zespołu, które mają dostęp do zamówień.</p>}
            </section>
          </fieldset>

          @if (f.id) {
            <section aria-labelledby="runs-h" class="border-t border-line pt-4">
              <h3 id="runs-h" class="step">Ostatnie uruchomienia</h3>
              @if (runs.isLoading()) {<p class="text-ink-muted">Wczytywanie…</p>}
              @else if (!runs.value()?.length) {<p class="text-ink-muted">Reguła jeszcze się nie uruchomiła.</p>}
              @else {
                <ul class="space-y-1.5">
                  @for (run of runs.value(); track run.orderId) {
                    <li class="flex flex-wrap gap-x-2">
                      <a class="sv-link" [routerLink]="['../zamowienia', run.orderId]">#{{ run.orderNumber }}</a>
                      <span [class]="run.failed ? 'text-danger-ink' : 'text-ink-soft'">{{ run.summary }}</span>
                      <time class="text-ink-muted" [attr.datetime]="run.ranAt" [title]="run.ranAt | svDate">{{ run.ranAt | svDate: 'relative' }}</time>
                    </li>
                  }
                </ul>
              }
            </section>
          }
        </form>
      }
      @if (canWrite && form()?.id) {<button dialog-actions type="button" sv-button variant="ghost" class="mr-auto !text-danger-ink" [disabled]="saving()" (click)="remove()">{{ confirmDelete() ? 'Kliknij, aby usunąć na stałe' : 'Usuń regułę' }}</button>}
      <button dialog-actions type="button" sv-button variant="secondary" (click)="close()">{{ canWrite ? 'Anuluj' : 'Zamknij' }}</button>
      @if (canWrite) {<button dialog-actions type="submit" form="rule-form" sv-button [loading]="saving()">Zapisz regułę</button>}
    </sv-dialog>
  `,
  styles: [`
    .step { margin-bottom: 8px; font-size: 13px; font-weight: 600; color: var(--color-ink); }
    .flow { min-width: 0; padding-top: 6px; }
    .flow section { position: relative; margin-top: 18px; padding-left: 46px; }
    .flow section:not(:last-child)::before {
      content: ''; position: absolute; left: 16px; top: 38px; bottom: -14px;
      border-left: 1px solid var(--color-line-strong);
    }
    .stage, .stage h3 { display: flex; align-items: center; gap: 8px; }
    .stage { justify-content: space-between; min-height: 34px; margin-bottom: 8px; }
    .stage h3 { font-size: 14px; font-weight: 600; color: var(--color-ink); }
    .stage h3 span {
      position: absolute; left: 0; display: grid; place-items: center; width: 34px; height: 34px;
      border-radius: 10px; color: #2456aa; background: #eaf1ff;
    }
    #if-h span { color: #965409; background: #fff3df; }
    #then-h span { color: #147361; background: #e3f6ef; }
    .stage .add { color: var(--color-primary-strong); padding-inline: 8px; }
    .hint { margin: -4px 0 10px; color: var(--color-ink-muted); }
    .row {
      display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr) auto;
      align-items: start; gap: 8px; padding: 10px; border: 1px solid var(--color-line);
      background: var(--color-hover); border-radius: 12px;
    }
    .row > * { min-width: 0; }
    .row > span { align-self: center; }
    .row > select:first-child:nth-last-child(2):has(+ .remove) { grid-column: 1 / 3; }
    .row textarea { min-height: 66px; resize: vertical; line-height: 1.45; }
    .money { position: relative; }
    .money span { position: absolute; top: 50%; right: 14px; translate: 0 -50%; pointer-events: none; }
    .money input { padding-right: 40px; }
    .remove { grid-area: 1 / 3; display: grid; place-items: center; width: 36px; height: 40px; border-radius: 10px; color: var(--color-ink-muted); }
    .remove:hover { background: var(--color-card); color: var(--color-danger-ink); }
    @media (max-width: 700px) {
      .flow section { padding-left: 0; }
      .flow section::before { display: none; }
      .stage h3 span { position: static; width: 30px; height: 30px; }
      .stage { flex-wrap: wrap; gap: 2px; }
      .stage .add { min-height: 44px; padding-inline: 4px; }
      .row { grid-template-columns: minmax(0, 1fr) auto; gap: 8px 0; padding: 8px; }
      .row > select:first-child:nth-last-child(2):has(+ .remove) { grid-column: 1; }
      .row > :nth-child(2):not(.remove) { grid-column: 1 / -1; }
      .remove { grid-area: 1 / 2; width: 44px; height: 44px; }
      .flow .sv-input { min-height: 44px; font-size: 16px; }
    }
    .results { position: absolute; z-index: 10; left: 0; right: 0; top: calc(100% + 4px); max-height: 240px; overflow-y: auto; border: 1px solid var(--color-line-strong);
      border-radius: var(--radius-control); background: var(--color-card); box-shadow: var(--shadow-card); padding: 4px; }
    .results button { display: block; width: 100%; text-align: left; padding: 7px 10px; border-radius: 6px; color: var(--color-ink); }
    .results button:hover, .results button:focus-visible { background: var(--color-hover); }
    .example { display: block; width: 100%; height: 100%; text-align: left; padding: 10px 12px; border: 1px solid var(--color-line); border-radius: var(--radius-control); font-size: 13px; }
    .example:hover { background: var(--color-hover); border-color: var(--color-line-strong); }
  `],
})
export class AutomationsPage {
  private readonly api = inject(AutomationsApi);
  private readonly catalog = inject(CatalogApi);
  private readonly ctx = inject(StoreContext);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly canWrite = this.ctx.can('STORE_SETTINGS_WRITE');
  protected readonly examples = EXAMPLES;
  protected readonly triggerOptions = Object.entries(TRIGGERS) as [AutomationTrigger, string][];
  protected readonly conditionOptions = Object.entries(CONDITIONS) as [AutomationConditionType, string][];
  protected readonly actionOptions = Object.entries(ACTIONS) as [AutomationActionType, string][];
  protected readonly payments = PAYMENTS;
  protected readonly condition = condition;
  protected readonly action = action;
  protected readonly describe = describeRule;

  protected readonly rules = rxResource({
    params: () => ({ t: this.ctx.tenantId() }),
    stream: ({ params }) => this.api.list(params.t),
  });
  protected readonly form = signal<RuleForm | null>(null);
  private readonly openId = computed(() => this.form()?.id ?? null);
  protected readonly runs = rxResource({
    params: () => { const id = this.openId(); return id ? { t: this.ctx.tenantId(), id } : undefined; },
    stream: ({ params }) => this.api.runs(params.t, params.id),
  });
  protected readonly saving = signal(false);
  /** Deleting takes a second click (the rule's history goes with it). */
  protected readonly confirmDelete = signal(false);
  protected readonly toggling = signal<string | null>(null);
  protected readonly searchRow = signal<number | null>(null);
  protected readonly query = signal('');
  protected readonly found = rxResource({
    params: () => { const q = this.query().trim(); return q.length > 1 ? { t: this.ctx.tenantId(), q } : undefined; },
    stream: ({ params }) => this.catalog.products(params.t, { q: params.q, page: 0, size: 8 }),
  });

  protected times(n: number): string {
    return plural(n, 'raz', 'razy', 'razy');
  }

  protected hasNotify(f: RuleForm): boolean {
    return f.actions.some((a) => a.type === 'NOTIFY_TEAM');
  }

  protected openNew(): void {
    this.open({ id: null, version: 0, name: '', trigger: 'ORDER_PLACED', conditions: [], actions: [action('TAG_CUSTOMER')] });
  }

  protected openExample(form: RuleForm): void {
    this.open(form);
  }

  protected openRule(r: AutomationRule): void {
    this.open({
      id: r.id, version: r.version, name: r.name, trigger: r.trigger,
      conditions: r.conditions.map((c) => condition(c.type, c)), actions: r.actions.map((a) => action(a.type, a)),
    });
  }

  private open(form: RuleForm): void {
    this.query.set('');
    this.searchRow.set(null);
    this.confirmDelete.set(false);
    this.form.set(form);
  }

  protected close(): void {
    this.form.set(null);
  }

  /** Złoty as typed ("500", "499,99") to grosze; NaN when it is not a number. */
  private static minor(text: string): number {
    const n = Number(text.replace(/\s/g, '').replace(',', '.'));
    return Number.isFinite(n) && text.trim() ? Math.round(n * 100) : NaN;
  }

  private input(f: RuleForm): AutomationRuleInput | string {
    const conditions: AutomationCondition[] = [];
    for (const c of f.conditions) {
      switch (c.type) {
        case 'ORDER_TOTAL_AT_LEAST':
        case 'ORDER_TOTAL_BELOW': {
          const amount = AutomationsPage.minor(c.amount);
          if (!(amount > 0)) return 'Podaj kwotę w warunku, np. 500.';
          conditions.push({ type: c.type, amountMinor: amount });
          break;
        }
        case 'CUSTOMER_ORDER_COUNT_AT_LEAST': conditions.push({ type: c.type, count: c.count }); break;
        case 'PAYMENT_METHOD': conditions.push({ type: c.type, paymentMethod: c.paymentMethod }); break;
        case 'CONTAINS_PRODUCT':
          if (!c.productId) return 'Wybierz produkt w warunku.';
          conditions.push({ type: c.type, productId: c.productId });
          break;
        default: conditions.push({ type: c.type });
      }
    }
    const actions: AutomationAction[] = f.actions.map((a) => ({ type: a.type, tag: a.tag || null, text: a.text || null }));
    return { name: f.name, trigger: f.trigger, conditions, actions, version: f.version };
  }

  protected async save(): Promise<void> {
    const f = this.form();
    if (!f || this.saving()) return;
    const input = this.input(f);
    if (typeof input === 'string') {
      this.toast.error(input);
      return;
    }
    this.saving.set(true);
    try {
      const t = this.ctx.tenantId();
      await firstValueFrom(f.id ? this.api.update(t, f.id, input) : this.api.create(t, input));
      this.toast.success(f.id ? 'Zapisano regułę' : 'Reguła działa od teraz');
      this.form.set(null);
      this.rules.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }

  protected async toggle(r: AutomationRule, enabled: boolean): Promise<void> {
    this.toggling.set(r.id);
    try {
      const saved = await firstValueFrom(this.api.setEnabled(this.ctx.tenantId(), r.id, enabled));
      this.rules.update((list) => list?.map((x) => (x.id === saved.id ? saved : x)));
      this.toast.success(enabled ? `Reguła „${r.name}” włączona` : `Reguła „${r.name}” wyłączona`);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.rules.reload();
    } finally {
      this.toggling.set(null);
    }
  }

  protected async remove(): Promise<void> {
    const f = this.form();
    if (!f?.id) return;
    if (!this.confirmDelete()) {
      this.confirmDelete.set(true);
      return;
    }
    this.saving.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), f.id));
      this.toast.success('Usunięto regułę');
      this.form.set(null);
      this.rules.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.saving.set(false);
    }
  }
}
