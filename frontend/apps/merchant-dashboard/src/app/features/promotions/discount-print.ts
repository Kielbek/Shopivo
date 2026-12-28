import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { DomSanitizer } from '@angular/platform-browser';
import { LucideDynamicIcon } from '@lucide/angular';
import { DiscountCode, DiscountCodesApi, IssuedGiftCard, StorefrontAdminApi, StoresApi } from '@shopivo/api-client';
import { AlertComponent, ButtonComponent, DialogComponent, ToastService, formatMoney, icons, rxResource } from '@shopivo/shared-ui';
import { toDataURL } from 'qrcode';
import { catchError, of } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { ACCENTS, CardContent, CardDesign, CardFormat, DESIGNS, FORMATS, cardDocument, cardSizeMm, perSheet, uniqueCardsDocument } from './discount-card';
import { cardConditions, cardValue } from './discount-helpers';

type LogoChoice = 'icon' | 'initial' | 'none' | `img:${string}`;
interface Saved { design: CardDesign; format: CardFormat; accent: string; logo: LogoChoice; message: string; conditions: boolean; qr: boolean }

const KEY = 'sv-discount-card';
const MM = 96 / 25.4;
const DEFAULT_MESSAGE = 'Dziękujemy za zakupy! Wpisz kod w koszyku przy kolejnym zamówieniu.';
const GIFT_MESSAGE = 'Wybierz coś dla siebie. Wpisz kod karty w koszyku, a jej saldo pokryje zakupy.';
const DATE = new Intl.DateTimeFormat('pl-PL', { timeZone: 'Europe/Warsaw', day: 'numeric', month: 'long', year: 'numeric' });

/**
 * "Karta do druku": a ready card with the store's logo and name, the discount and its code, in four designs and three
 * print formats. The preview is the very document that is printed. Choices are remembered per store in this browser.
 */
@Component({
  selector: 'sv-discount-print',
  imports: [FormsModule, LucideDynamicIcon, DialogComponent, ButtonComponent, AlertComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    .lbl { display: block; margin-bottom: 6px; font-size: 12.5px; font-weight: 600; color: var(--color-ink); }
    .grp + .grp { margin-top: 18px; }
    .chip { display: inline-flex; align-items: center; gap: 8px; height: 34px; padding: 0 12px; border-radius: 8px; border: 1px solid var(--color-line);
      background: var(--color-card); font-size: 13px; color: var(--color-ink-soft); cursor: pointer; }
    .chip:hover { border-color: var(--color-line-strong); color: var(--color-ink); }
    .chip.on { border-color: var(--color-ink); color: var(--color-ink); box-shadow: inset 0 0 0 1px var(--color-ink); }
    .sw { width: 26px; height: 26px; border-radius: 50%; border: 2px solid var(--color-card); box-shadow: 0 0 0 1px var(--color-line); cursor: pointer; }
    .sw.on { box-shadow: 0 0 0 2px var(--color-ink); }
    .thumb { display: grid; place-items: center; width: 44px; height: 44px; border-radius: 8px; border: 1px solid var(--color-line); background: #fff; cursor: pointer; overflow: hidden; }
    .thumb.on { box-shadow: 0 0 0 2px var(--color-ink); border-color: transparent; }
    .thumb img { max-width: 36px; max-height: 36px; object-fit: contain; }
    .fmt { display: flex; gap: 10px; align-items: flex-start; padding: 8px 10px; border-radius: 8px; cursor: pointer; }
    .fmt:hover { background: var(--color-hover); }
    .fmt input { margin-top: 3px; accent-color: var(--color-ink); }
    .mini { width: 18px; height: 24px; border-radius: 3px; box-shadow: inset 0 0 0 1px var(--color-line-strong); }
  `,
  template: `
    <sv-dialog [heading]="gift() ? 'Karta podarunkowa do druku' : 'Karta rabatowa do druku'" [width]="980" [open]="open()" (closed)="closed.emit()">
      @if (discount() || gift()) {
        @let d = discount();
        <div class="grid gap-6 md:grid-cols-[minmax(0,1fr)_360px]">
          <div class="flex min-h-[420px] flex-col items-center justify-center rounded-[12px] bg-canvas p-6">
            <div [style.width.px]="frame().w * frame().scale" [style.height.px]="frame().h * frame().scale" class="shrink-0">
              <iframe [title]="gift() ? 'Podgląd karty podarunkowej' : 'Podgląd karty rabatowej'" class="pointer-events-none origin-top-left rounded-[4px] border-0 bg-white shadow-[0_12px_32px_-12px_rgb(0_0_0/.35)]"
                [style.width.px]="frame().w" [style.height.px]="frame().h" [style.transform]="'scale(' + frame().scale + ')'" [attr.srcdoc]="previewDoc()"></iframe>
            </div>
            <p class="mt-4 text-center text-[12px] text-ink-muted">{{ formatInfo().hint }}</p>
          </div>

          <div class="min-w-0 text-[13px]">
            @if (d && d.status !== 'ACTIVE' && d.status !== 'SCHEDULED') {
              <sv-alert tone="warning" class="mb-4">Ten kod jest teraz {{ d.status === 'DISABLED' ? 'wyłączony' : d.status === 'EXPIRED' ? 'po terminie' : 'wykorzystany' }} — klient z karty z niego nie skorzysta.</sv-alert>
            }
            <div class="grp">
              <span class="lbl" id="dp-design">Wzór</span>
              <div class="flex flex-wrap gap-2" role="radiogroup" aria-labelledby="dp-design">
                @for (x of designs; track x.id) {
                  <button type="button" role="radio" class="chip" [class.on]="design() === x.id" [attr.aria-checked]="design() === x.id" (click)="design.set(x.id)">
                    <span class="mini" [style.background]="swatch(x.id)"></span>{{ x.label }}
                  </button>
                }
              </div>
            </div>

            <div class="grp">
              <span class="lbl" id="dp-accent">Kolor</span>
              <div class="flex flex-wrap items-center gap-2" role="radiogroup" aria-labelledby="dp-accent">
                @for (a of accents; track a) {
                  <button type="button" role="radio" class="sw" [class.on]="accent() === a" [style.background]="a" [attr.aria-checked]="accent() === a" [attr.aria-label]="'Kolor ' + a" (click)="accent.set(a)"></button>
                }
                <label class="ml-1 inline-flex cursor-pointer items-center gap-2 text-ink-soft">
                  <input type="color" class="size-7 cursor-pointer rounded border border-line bg-transparent p-0" [ngModel]="accent()" (ngModelChange)="accent.set($event)" aria-label="Własny kolor" />Własny
                </label>
              </div>
            </div>

            <div class="grp">
              <span class="lbl" id="dp-logo">Logo</span>
              <div class="flex flex-wrap items-center gap-2" role="radiogroup" aria-labelledby="dp-logo">
                @if (iconSrc(); as src) {
                  <button type="button" role="radio" class="thumb" [class.on]="logo() === 'icon'" [attr.aria-checked]="logo() === 'icon'" aria-label="Ikona sklepu" (click)="logo.set('icon')"><img [src]="src" alt="" /></button>
                }
                <button type="button" role="radio" class="thumb text-[15px] font-bold text-white" [style.background]="accent()" [class.on]="logo() === 'initial'" [attr.aria-checked]="logo() === 'initial'" aria-label="Inicjał sklepu" (click)="logo.set('initial')">{{ initial() }}</button>
                @for (img of library(); track img.id) {
                  <button type="button" role="radio" class="thumb" [class.on]="logo() === 'img:' + img.id" [attr.aria-checked]="logo() === 'img:' + img.id" [attr.aria-label]="'Obraz ' + (img.alt || 'z biblioteki')" (click)="pickImage(img.id)"><img [src]="img.src" alt="" /></button>
                }
                <button type="button" role="radio" class="chip" [class.on]="logo() === 'none'" [attr.aria-checked]="logo() === 'none'" (click)="logo.set('none')">Tylko nazwa</button>
              </div>
              <p class="mt-1.5 text-[12px] text-ink-muted">Ikona sklepu i obrazy z biblioteki Wyglądu sklepu. Nazwa: {{ storeName() }}.</p>
            </div>

            <div class="grp grid grid-cols-[1fr_1.3fr] gap-2">
              <div><label class="lbl" for="dp-value">Wartość</label><input id="dp-value" class="sv-input h-[34px] text-[13px]" maxlength="28" [ngModel]="value()" (ngModelChange)="value.set($event)" /></div>
              <div><label class="lbl" for="dp-cap">Dopisek</label><input id="dp-cap" class="sv-input h-[34px] text-[13px]" maxlength="40" [ngModel]="caption()" (ngModelChange)="caption.set($event)" /></div>
            </div>
            @if (format() !== 'CARD') {
              <div class="grp">
                <label class="lbl" for="dp-msg">Wiadomość</label>
                <textarea id="dp-msg" class="sv-input min-h-[60px] py-2 text-[13px]" maxlength="160" rows="2" [ngModel]="message()" (ngModelChange)="message.set($event)"></textarea>
              </div>
            }
            <div class="grp space-y-2">
              <label class="flex cursor-pointer items-center gap-2.5"><input type="checkbox" class="sv-checkbox" [ngModel]="showConditions()" (ngModelChange)="showConditions.set($event)" />
                <span>{{ gift() ? 'Ważność karty' : 'Warunki rabatu' }} <span class="text-ink-muted">({{ conditions().length ? conditions().join(', ').toLowerCase() : 'brak' }})</span></span></label>
              <label class="flex items-center gap-2.5" [class.cursor-pointer]="!!storeUrl()" [class.opacity-60]="!storeUrl()">
                <input type="checkbox" class="sv-checkbox" [disabled]="!storeUrl()" [ngModel]="showQr() && !!storeUrl()" (ngModelChange)="showQr.set($event)" />
                <span>{{ gift() ? 'Kod QR do sklepu' : 'Kod QR do sklepu — po zeskanowaniu kod sam wpisze się przy kasie' }}</span></label>
              @if (!storeUrl()) {<p class="pl-7 text-[12px] text-ink-muted">Sklep nie ma jeszcze adresu — kod QR pojawi się po publikacji.</p>}
              @else if (ctx.store()?.status !== 'PUBLISHED') {<p class="pl-7 text-[12px] text-ink-muted">Sklep nie jest jeszcze opublikowany — opublikuj go, zanim rozdasz karty.</p>}
            </div>

            @if (d && (unused().length || d.uniqueOnly)) {
              <div class="grp">
                <span class="lbl">Kody na kartach</span>
                <div class="-mx-2.5">
                  <label class="fmt" [class.opacity-60]="d.uniqueOnly"><input type="radio" name="dp-mode" value="shared" [disabled]="d.uniqueOnly" [ngModel]="mode()" (ngModelChange)="mode.set($event)" />
                    <span><span class="block font-medium text-ink">Ten sam kod {{ d.code }} na każdej karcie</span>
                      <span class="block text-[12px] text-ink-muted">{{ d.uniqueOnly ? 'Wyłączony — rabat przyjmuje tylko kody jednorazowe.' : 'Kod działa tyle razy, ile pozwala limit rabatu.' }}</span></span></label>
                  <label class="fmt" [class.opacity-60]="!unused().length"><input type="radio" name="dp-mode" value="unique" [disabled]="!unused().length" [ngModel]="mode()" (ngModelChange)="mode.set($event)" />
                    <span><span class="block font-medium text-ink">Kody jednorazowe — każda karta z innym kodem</span>
                      <span class="block text-[12px] text-ink-muted">{{ unused().length ? unused().length + ' niewykorzystanych kodów.' : 'Brak niewykorzystanych kodów — utwórz je w edycji rabatu.' }} Każdy działa raz.</span></span></label>
                </div>
              </div>
            }

            <div class="grp">
              <span class="lbl">Format</span>
              <div class="-mx-2.5">
                @for (f of formats; track f.id) {
                  <label class="fmt"><input type="radio" name="dp-format" [value]="f.id" [ngModel]="format()" (ngModelChange)="format.set($event)" />
                    <span><span class="block font-medium text-ink">{{ f.label }}</span><span class="block text-[12px] text-ink-muted">{{ f.hint }}</span></span></label>
                }
              </div>
              @if (mode() === 'unique') {
                <div class="mt-2 flex flex-wrap items-center gap-2">
                  <label class="text-ink-soft" for="dp-from">Od kodu nr</label>
                  <input id="dp-from" type="number" min="1" [max]="unused().length" class="sv-input h-[32px] w-20 text-[13px] tabular-nums" [ngModel]="from()" (ngModelChange)="from.set(clamp($event, 1, unused().length))" />
                  <label class="text-ink-soft" for="dp-count">liczba kart</label>
                  <input id="dp-count" type="number" min="1" [max]="unused().length" class="sv-input h-[32px] w-20 text-[13px] tabular-nums" [ngModel]="count()" (ngModelChange)="count.set(clamp($event, 1, unused().length))" />
                </div>
                <p class="mt-1.5 text-[12px] text-ink-muted">{{ picked().length }} {{ plural(picked().length) }}: {{ picked()[0]?.code }}{{ picked().length > 1 ? ' … ' + picked()[picked().length - 1].code : '' }}{{ format() !== 'A6' ? ' · ' + sheets() + ' ' + (sheets() === 1 ? 'arkusz' : sheets() < 5 ? 'arkusze' : 'arkuszy') : '' }}. Kolejność jak na liście kodów w edycji rabatu.</p>
              } @else {
                <div class="mt-2 flex items-center gap-2">
                  <label class="text-ink-soft" for="dp-copies">{{ format() === 'A6' ? 'Liczba kart' : 'Liczba arkuszy' }}</label>
                  <input id="dp-copies" type="number" min="1" max="50" class="sv-input h-[32px] w-20 text-[13px] tabular-nums" [ngModel]="copies()" (ngModelChange)="copies.set(clampCopies($event))" />
                  <span class="text-[12px] text-ink-muted">= {{ total() }} {{ plural(total()) }}</span>
                </div>
              }
            </div>
          </div>
        </div>
      }
      <ng-container dialog-actions>
        <p class="mr-auto hidden text-[12px] text-ink-muted sm:block">W oknie drukowania wybierz skalę 100% i brak marginesów. Możesz też zapisać PDF.</p>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Anuluj</button>
        <button sv-button type="button" [disabled]="busy()" (click)="print()"><svg [lucideIcon]="icons.printer" />{{ busy() ? 'Przygotowuję…' : 'Drukuj' }}</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class DiscountPrintDialog {
  protected readonly ctx = inject(StoreContext);
  private readonly admin = inject(StorefrontAdminApi);
  private readonly stores = inject(StoresApi);
  private readonly codesApi = inject(DiscountCodesApi);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly designs = DESIGNS;
  protected readonly formats = FORMATS;
  protected readonly accents = ACCENTS;

  readonly discount = input<DiscountCode | null>(null);
  /** A gift card just issued (its full code is known only now): printed instead of a discount. */
  readonly gift = input<IssuedGiftCard | null>(null);
  readonly open = input(false);
  readonly closed = output<void>();

  protected readonly design = signal<CardDesign>('classic');
  protected readonly format = signal<CardFormat>('A6');
  protected readonly accent = signal(ACCENTS[0]);
  protected readonly logo = signal<LogoChoice>('initial');
  protected readonly value = signal('');
  protected readonly caption = signal('');
  protected readonly message = signal(DEFAULT_MESSAGE);
  protected readonly showConditions = signal(true);
  protected readonly showQr = signal(true);
  protected readonly copies = signal(1);
  private readonly qr = signal<string | null>(null);
  protected readonly mode = signal<'shared' | 'unique'>('shared');
  protected readonly from = signal(1);
  protected readonly count = signal(1);
  protected readonly busy = signal(false);

  private readonly uniqueList = rxResource({
    params: () => {
      const d = this.discount();
      return this.open() && d && d.uniqueTotal > 0 ? { t: this.ctx.tenantId(), id: d.id, n: d.uniqueUsed } : undefined;
    },
    stream: ({ params }) => this.codesApi.uniqueCodes(params.t, params.id).pipe(catchError(() => of(null))),
  });
  protected readonly unused = computed(() => (this.uniqueList.value()?.codes ?? []).filter((c) => !c.usedAt));
  protected readonly picked = computed(() => this.unused().slice(this.from() - 1, this.from() - 1 + this.count()));
  protected readonly sheets = computed(() => Math.ceil(this.picked().length / perSheet(this.format())));

  private readonly favicon = rxResource({
    params: () => (this.open() ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.admin.favicon(params).pipe(catchError(() => of({ favicon: null }))),
  });
  private readonly images = rxResource({
    params: () => (this.open() ? this.ctx.tenantId() : undefined),
    stream: ({ params }) => this.admin.themeImages(params).pipe(catchError(() => of([]))),
  });
  private readonly config = rxResource({ stream: () => this.stores.config().pipe(catchError(() => of(null))) });

  protected readonly storeName = computed(() => this.ctx.store()?.name ?? 'Sklep');
  protected readonly initial = computed(() => (this.storeName().trim()[0] ?? 'S').toUpperCase());
  protected readonly iconSrc = computed(() => abs(this.favicon.value()?.favicon?.src ?? null));
  protected readonly library = computed(() => (this.images.value() ?? []).slice(0, 10).map((i) => ({
    id: i.id, alt: i.alt, src: abs(i.urls['medium'] ?? i.urls['small'] ?? Object.values(i.urls)[0] ?? null) ?? '',
  })).filter((i) => i.src));
  protected readonly conditions = computed(() => {
    const g = this.gift();
    if (g) return [g.card.expiresAt ? `Ważna do ${DATE.format(new Date(g.card.expiresAt))}` : 'Bez terminu ważności', 'Do wykorzystania w sklepie internetowym'];
    const d = this.discount();
    return d ? cardConditions(d) : [];
  });
  protected readonly storeUrl = computed(() => {
    const host = this.ctx.store()?.primaryHostname;
    if (!host) return null;
    return (this.config.value()?.storefrontUrlTemplate ?? 'https://{host}').replace('{host}', host).replace(/\/+$/, '');
  });
  protected readonly formatInfo = computed(() => FORMATS.find((f) => f.id === this.format())!);
  protected readonly total = computed(() => this.copies() * perSheet(this.format()));

  private readonly logoSrc = computed(() => {
    const l = this.logo();
    if (l === 'icon') return this.iconSrc();
    if (l.startsWith('img:')) return this.library().find((i) => 'img:' + i.id === l)?.src ?? null;
    return null;
  });

  private readonly content = computed<CardContent | null>(() => {
    const g = this.gift();
    if (g) {
      return {
        design: this.design(), format: this.format(), accent: this.accent(), store: this.storeName(),
        logo: this.logoSrc(), showLogo: this.logo() !== 'none', value: this.value().trim() || formatMoney(g.card.initialMinor),
        caption: this.caption().trim(), message: this.message().trim(), code: g.code, conditions: this.showConditions() ? this.conditions() : [],
        host: this.ctx.store()?.primaryHostname ?? null, qr: this.showQr() ? this.qr() : null, codeLabel: 'Kod karty podarunkowej',
      };
    }
    const d = this.discount();
    if (!d?.code) return null;
    return {
      design: this.design(), format: this.format(), accent: this.accent(), store: this.storeName(),
      logo: this.logoSrc(), showLogo: this.logo() !== 'none', value: this.value().trim() || cardValue(d).value, caption: this.caption().trim(),
      message: this.message().trim(), code: this.mode() === 'unique' ? this.picked()[0]?.code ?? d.code : d.code, conditions: this.showConditions() ? this.conditions() : [],
      host: this.ctx.store()?.primaryHostname ?? null, qr: this.showQr() ? (this.mode() === 'unique' ? this.firstQr() : this.qr()) : null,
    };
  });

  protected readonly previewDoc = computed(() => {
    const c = this.content();
    return c ? this.sanitizer.bypassSecurityTrustHtml(cardDocument(c, true)) : null;
  });

  private readonly firstQr = signal<string | null>(null);

  /** Card size in CSS px and the scale that fits the preview area. */
  protected readonly frame = computed(() => {
    const s = cardSizeMm(this.format());
    const w = s.w * MM, h = s.h * MM;
    return { w, h, scale: Math.min(500 / w, 540 / h, 1.5) };
  });

  constructor() {
    // Starting values for the discount being printed; the merchant's last design for this store
    effect(() => {
      const g = this.gift();
      if (!g || !this.open()) return;
      this.value.set(formatMoney(g.card.initialMinor));
      this.caption.set(g.card.recipientName ? `Dla: ${g.card.recipientName}` : 'Karta podarunkowa');
      this.message.set(g.card.message?.trim().slice(0, 160) || GIFT_MESSAGE);
      this.copies.set(1);
      this.mode.set('shared');
      const saved = this.restore();
      if (saved) {
        this.design.set(saved.design); this.format.set(saved.format); this.accent.set(saved.accent); this.logo.set(saved.logo);
        this.showConditions.set(saved.conditions); this.showQr.set(saved.qr);
      }
    });
    effect(() => {
      const d = this.discount();
      if (!d || !this.open()) return;
      const v = cardValue(d);
      this.value.set(v.value);
      this.caption.set(v.caption);
      this.copies.set(1);
      this.from.set(1);
      this.mode.set(d.uniqueOnly ? 'unique' : 'shared');
      const saved = this.restore();
      if (saved) {
        this.design.set(saved.design); this.format.set(saved.format); this.accent.set(saved.accent); this.logo.set(saved.logo);
        this.message.set(saved.message); this.showConditions.set(saved.conditions); this.showQr.set(saved.qr);
      }
    });
    // The store icon is the natural logo once it is known (unless the merchant chose otherwise before)
    effect(() => {
      if (this.iconSrc() && !this.restore()) this.logo.set('icon');
    });
    // Kody jednorazowe: all unused ones by default; the shared code when there are none
    effect(() => {
      const n = this.unused().length;
      this.count.set(Math.max(1, n));
      if (!n && this.mode() === 'unique' && !this.discount()?.uniqueOnly) this.mode.set('shared');
    });
    effect(() => {
      const url = this.storeUrl(), code = this.picked()[0]?.code;
      if (!url || !code || this.mode() !== 'unique') { this.firstQr.set(null); return; }
      this.qrOf(url, code).then((data) => this.firstQr.set(data));
    });
    effect(() => {
      const url = this.storeUrl(), code = this.discount()?.code, gift = !!this.gift();
      if (!url || (!code && !gift)) { this.qr.set(null); return; }
      // A gift card's code stays off the link: whoever scans the card only gets to the store
      toDataURL(gift ? `${url}/` : `${url}/?kod=${encodeURIComponent(code!)}`, { margin: 0, width: 360, errorCorrectionLevel: 'M' })
        .then((data) => this.qr.set(data)).catch(() => this.qr.set(null));
    });
  }

  protected pickImage(id: string): void {
    this.logo.set(`img:${id}`);
  }

  protected swatch(d: CardDesign): string {
    const a = this.accent();
    return d === 'dark' ? '#141414' : d === 'color' ? a : d === 'ticket' ? `linear-gradient(${a} 0 55%, #fff 55%)` : '#fff';
  }

  protected clamp(v: unknown, min: number, max: number): number {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(Math.max(min, max), Math.max(min, n)) : min;
  }

  protected plural(n: number): string {
    return n === 1 ? 'karta' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? 'karty' : 'kart';
  }

  private qrOf(url: string, code: string): Promise<string | null> {
    return toDataURL(`${url}/?kod=${encodeURIComponent(code)}`, { margin: 0, width: 360, errorCorrectionLevel: 'M' }).catch(() => null);
  }

  protected clampCopies(v: unknown): number {
    const n = Math.round(Number(v));
    return Number.isFinite(n) ? Math.min(50, Math.max(1, n)) : 1;
  }

  protected async print(): Promise<void> {
    const c = this.content();
    if (!c || this.busy()) return;
    this.remember();
    // opened right away (inside the click), filled once the QR codes are ready
    const win = window.open('', '_blank', 'width=900,height=1000');
    if (!win) {
      this.toast.error('Przeglądarka zablokowała okno drukowania. Zezwól na wyskakujące okna dla panelu.');
      return;
    }
    let html: string;
    if (this.mode() === 'unique') {
      this.busy.set(true);
      const url = this.storeUrl();
      const items = await Promise.all(this.picked().map(async (u) => ({
        code: u.code, qr: c.qr && url ? await this.qrOf(url, u.code) : null,
      })));
      this.busy.set(false);
      html = uniqueCardsDocument(c, items);
    } else {
      html = cardDocument(c, false, this.copies());
    }
    win.document.open();
    win.document.write(html);
    win.document.close();
    const go = () => { win.focus(); win.print(); };
    const imgs = [...win.document.images].filter((i) => !i.complete);
    if (!imgs.length) setTimeout(go, 150);
    else {
      let left = imgs.length;
      const done = () => { if (--left === 0) go(); };
      imgs.forEach((i) => { i.addEventListener('load', done, { once: true }); i.addEventListener('error', done, { once: true }); });
    }
  }

  private storageKey(): string {
    return `${this.gift() ? 'sv-gift-card' : KEY}:${this.ctx.tenantId()}`;
  }

  private restore(): Saved | null {
    try {
      const s = JSON.parse(localStorage.getItem(this.storageKey()) ?? 'null') as Saved | null;
      return s && DESIGNS.some((d) => d.id === s.design) && FORMATS.some((f) => f.id === s.format) ? s : null;
    } catch { return null; }
  }

  private remember(): void {
    const s: Saved = { design: this.design(), format: this.format(), accent: this.accent(), logo: this.logo(), message: this.message(),
      conditions: this.showConditions(), qr: this.showQr() };
    try { localStorage.setItem(this.storageKey(), JSON.stringify(s)); } catch { /* storage unavailable: defaults next time */ }
  }
}

function abs(src: string | null): string | null {
  if (!src) return null;
  if (src.startsWith('data:')) return src;
  try { return new URL(src, location.origin).href; } catch { return null; }
}
