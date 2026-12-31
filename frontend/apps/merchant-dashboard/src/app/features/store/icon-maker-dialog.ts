import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { ButtonComponent, DialogComponent } from '@shopivo/shared-ui';
import {
  DARK_INK, ICON_COLORS, ICON_FONTS, ICON_SHAPES, ICON_SYMBOLS, autoInk, buildIconSvg, cleanIconText, contrastRatio,
  loadIconFonts, shade, suggestIcons, svgDataUri, symbolSvg, type IconFonts, type IconSpec,
} from './icon-maker';
import { StoreContext } from './store-context';

const SAME = (a: IconSpec, b: IconSpec) => JSON.stringify(a) === JSON.stringify(b);

/**
 * "Utwórz ikonę": a simple icon maker — ready proposals from the store's name and industry, then letters or a symbol,
 * shape, background (colour or gradient), colour of the sign and typeface, with a live preview in a browser tab, on a
 * phone's home screen and in the panel. A centred window on desktop, a panel from the bottom on phones.
 */
@Component({
  selector: 'sv-icon-maker-dialog',
  imports: [ButtonComponent, DialogComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog heading="Utwórz ikonę" [open]="open()" [width]="800" [sheet]="true" (closed)="closed.emit()">
      <div class="grid gap-5 md:grid-cols-[minmax(0,1fr)_236px]">
        <!-- preview: on top on phones, on the right on desktop -->
        <aside class="order-first md:order-last" aria-label="Podgląd">
          <div class="flex items-center gap-4 rounded-[var(--radius-card)] bg-canvas p-3 md:sticky md:top-0 md:flex-col md:items-stretch md:gap-3 md:p-4">
            <div class="grid shrink-0 place-items-center md:py-2">
              @if (preview(); as p) {
                <img [src]="p" alt="Podgląd ikony" class="size-[84px] drop-shadow-[0_6px_14px_rgba(15,23,42,0.18)] md:size-[120px]" />
              } @else {
                <span class="size-[84px] animate-pulse rounded-[22%] bg-line md:size-[120px]"></span>
              }
            </div>
            <div class="grid min-w-0 flex-1 gap-2.5">
              <!-- browser tab -->
              <div class="rounded-t-[8px] border border-b-0 border-line bg-surface px-2 pt-1.5">
                <div class="flex items-center gap-1.5 rounded-t-[6px] bg-card px-2 py-1.5 shadow-[0_0_0_1px_var(--color-line)]">
                  @if (preview(); as p) {<img [src]="p" alt="" class="size-4 shrink-0" />} @else {<span class="size-4 shrink-0 rounded-[4] bg-line"></span>}
                  <span class="min-w-0 flex-1 truncate text-[11.5px] text-ink">{{ storeName() }}</span>
                  <span class="text-[11px] text-ink-muted">×</span>
                </div>
              </div>
              <div class="flex items-center gap-3">
                <!-- phone home screen -->
                <div class="grid w-[76px] shrink-0 justify-items-center gap-1 rounded-[12px] bg-[linear-gradient(160deg,#1e293b,#475569)] px-2 pb-1.5 pt-2.5">
                  @if (preview(); as p) {<img [src]="p" alt="" class="size-11 rounded-[10]" />} @else {<span class="size-11 rounded-[10] bg-white/20"></span>}
                  <span class="w-full truncate text-center text-[9.5px] text-white">{{ storeName() }}</span>
                </div>
                <!-- panel store switcher -->
                <div class="flex min-w-0 flex-1 items-center gap-2 rounded-[10px] border border-line bg-card px-2 py-1.5">
                  @if (preview(); as p) {<img [src]="p" alt="" class="size-6 shrink-0 rounded-[6px]" />} @else {<span class="size-6 shrink-0 rounded-[6px] bg-line"></span>}
                  <span class="min-w-0 truncate text-[12px] font-medium text-ink">{{ storeName() }}</span>
                </div>
              </div>
              <p class="hidden text-[11.5px] leading-4 text-ink-muted md:block">Karta przeglądarki, ekran telefonu i panel.</p>
            </div>
          </div>
        </aside>

        <div class="min-w-0 space-y-5">
          <section>
            <h3 class="mb-2 text-[12.5px] font-semibold text-ink">Propozycje dla Twojego sklepu</h3>
            <div class="grid grid-cols-6 gap-2">
              @for (s of proposals(); track $index) {
                <button type="button" class="grid aspect-square place-items-center rounded-[12px] border bg-card p-1.5 transition hover:border-line-strong"
                  [class]="selected($index) ? 'border-ink ring-1 ring-ink' : 'border-line'" [attr.aria-pressed]="selected($index)"
                  [attr.aria-label]="'Propozycja ' + ($index + 1)" (click)="pick(s.spec)">
                  @if (s.uri) {<img [src]="s.uri" alt="" class="size-full max-w-[52px]" />} @else {<span class="size-full max-w-[52px] animate-pulse rounded-[22%] bg-line"></span>}
                </button>
              }
            </div>
          </section>

          <section>
            <div class="mb-2 flex items-center justify-between gap-3">
              <h3 class="text-[12.5px] font-semibold text-ink">Znak</h3>
              <div class="inline-flex rounded-[10px] bg-surface p-0.5" role="group" aria-label="Rodzaj znaku">
                <button type="button" [class]="tab(spec().kind === 'text')" (click)="set({ kind: 'text' })">Litery</button>
                <button type="button" [class]="tab(spec().kind === 'symbol')" (click)="set({ kind: 'symbol' })">Symbol</button>
              </div>
            </div>
            @if (spec().kind === 'text') {
              <div class="flex flex-wrap items-center gap-2">
                <input class="sv-input !h-10 w-[84px] text-center text-[16px] font-semibold tracking-wide" aria-label="Litery (1–2 znaki)"
                  maxlength="4" autocomplete="off" spellcheck="false" [value]="spec().text" (input)="typed($any($event.target))" />
                @for (f of fonts; track f.id) {
                  <button type="button" [class]="chip(spec().font === f.id)" [attr.aria-pressed]="spec().font === f.id" (click)="set({ font: f.id })">{{ f.label }}</button>
                }
              </div>
              @if (fontsError()) {
                <p class="sv-error-text mt-1.5" role="alert">Nie udało się wczytać krojów pisma. Wybierz symbol albo
                  <button type="button" class="underline" (click)="loadFonts()">spróbuj ponownie</button>.</p>
              } @else if (missingGlyph()) {
                <p class="sv-error-text mt-1.5" role="alert">Ten krój nie ma takiego znaku — wpisz inną literę albo wybierz inny krój.</p>
              } @else {
                <p class="sv-hint-text mt-1.5">1 lub 2 znaki — np. pierwsza litera nazwy albo inicjały.</p>
              }
            } @else {
              <div class="grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(auto-fill,minmax(40px,1fr))]">
                @for (s of symbols; track s.id) {
                  <button type="button" class="grid aspect-square place-items-center rounded-[10px] border p-2 transition hover:bg-hover"
                    [class]="spec().symbol === s.id ? 'border-ink bg-hover ring-1 ring-ink' : 'border-line bg-card'"
                    [attr.aria-pressed]="spec().symbol === s.id" [attr.aria-label]="s.label" [title]="s.label" (click)="set({ symbol: s.id })">
                    <img [src]="s.uri" alt="" class="size-5" />
                  </button>
                }
              </div>
            }
          </section>

          <section>
            <h3 class="mb-2 text-[12.5px] font-semibold text-ink">Kształt</h3>
            <div class="flex flex-wrap gap-2">
              @for (s of shapes; track s.id) {
                <button type="button" [class]="chip(spec().shape === s.id)" [attr.aria-pressed]="spec().shape === s.id" (click)="set({ shape: s.id })">
                  <span class="size-3.5 bg-current" [class]="s.id === 'circle' ? 'rounded-full' : s.id === 'rounded' ? 'rounded-[4px]' : ''"></span>
                  {{ s.label }}</button>
              }
            </div>
          </section>

          <section>
            <div class="mb-2 flex items-center justify-between gap-3">
              <h3 class="text-[12.5px] font-semibold text-ink">Tło</h3>
              <label class="flex cursor-pointer items-center gap-2 text-[12.5px] text-ink-soft">
                <input type="checkbox" class="size-4 accent-[var(--color-ink)]" [checked]="!!spec().bg2" (change)="gradient($any($event.target).checked)" />
                Gradient</label>
            </div>
            <div class="flex flex-wrap items-center gap-1.5">
              @for (c of colors; track c) {
                <button type="button" class="size-7 rounded-full border border-black/10 transition hover:scale-105"
                  [class.ring-2]="spec().bg === c" [class.ring-offset-2]="spec().bg === c" [class.ring-ink]="spec().bg === c"
                  [style.background]="c" [attr.aria-pressed]="spec().bg === c" [attr.aria-label]="'Kolor tła ' + c" (click)="setBg(c)"></button>
              }
              <label class="relative grid size-7 cursor-pointer place-items-center overflow-hidden rounded-full border border-line-strong bg-[conic-gradient(#ef4444,#eab308,#22c55e,#06b6d4,#3b82f6,#a855f7,#ef4444)]"
                title="Własny kolor tła" [class.ring-2]="customBg()" [class.ring-offset-2]="customBg()" [class.ring-ink]="customBg()">
                <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Własny kolor tła" [value]="spec().bg" (input)="setBg($any($event.target).value)" />
              </label>
            </div>
            @if (spec().bg2) {
              <div class="mt-3 flex items-center gap-3 text-[12.5px] text-ink-soft">
                <span>Drugi kolor gradientu</span>
                <label class="relative size-8 cursor-pointer overflow-hidden rounded-full border border-line-strong" [style.background]="spec().bg2">
                  <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Drugi kolor gradientu" [value]="spec().bg2" (input)="set({ bg2: $any($event.target).value })" />
                </label>
              </div>
            }
          </section>

          <section>
            <h3 class="mb-2 text-[12.5px] font-semibold text-ink">Kolor znaku</h3>
            <div class="flex flex-wrap items-center gap-2">
              <button type="button" [class]="chip(spec().fg === null)" [attr.aria-pressed]="spec().fg === null" (click)="set({ fg: null })">Automatyczny</button>
              <button type="button" [class]="chip(spec().fg === '#ffffff')" [attr.aria-pressed]="spec().fg === '#ffffff'" (click)="set({ fg: '#ffffff' })">
                <span class="size-3.5 rounded-full border border-line-strong bg-white"></span>Biały</button>
              <button type="button" [class]="chip(spec().fg === dark)" [attr.aria-pressed]="spec().fg === dark" (click)="set({ fg: dark })">
                <span class="size-3.5 rounded-full bg-[#111827]"></span>Czarny</button>
              <label class="relative cursor-pointer" [class]="chip(customFg())">
                <span class="size-3.5 rounded-full border border-line-strong" [style.background]="spec().fg ?? ink()"></span>Własny
                <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" aria-label="Własny kolor znaku" [value]="spec().fg ?? ink()" (input)="set({ fg: $any($event.target).value })" />
              </label>
            </div>
            @if (lowContrast()) {
              <p class="mt-1.5 text-[12.5px] text-warning-ink">Znak słabo odcina się od tła — w małej karcie przeglądarki może być nieczytelny.</p>
            }
          </section>
        </div>
      </div>

      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="closed.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="busy()" [disabled]="!svg()" (click)="svg() && save.emit(svg()!)">Zapisz ikonę</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class IconMakerDialogComponent {
  private readonly ctx = inject(StoreContext);
  readonly open = input(false);
  readonly busy = input(false);
  readonly closed = output<void>();
  /** The finished SVG code. */
  readonly save = output<string>();

  protected readonly fonts = ICON_FONTS;
  protected readonly shapes = ICON_SHAPES;
  protected readonly colors = ICON_COLORS;
  protected readonly dark = DARK_INK;
  protected readonly symbols = ICON_SYMBOLS.map((s) => ({ ...s, uri: svgDataUri(symbolSvg(s.id, '#334155')) }));

  protected readonly storeName = computed(() => this.ctx.store()?.name || 'Twój sklep');
  private readonly suggestions = computed(() => suggestIcons(this.storeName(), this.ctx.store()?.industry ?? null));
  private readonly loadedFonts = signal<IconFonts | null>(null);
  protected readonly fontsError = signal(false);
  protected readonly spec = signal<IconSpec>(suggestIcons('', null)[0]);
  /** The merchant changed something: reopening keeps their icon instead of the first proposal. */
  private touched = false;

  protected readonly proposals = computed(() =>
    this.suggestions().map((spec) => {
      const svg = buildIconSvg(spec, this.loadedFonts());
      return { spec, uri: svg ? svgDataUri(svg) : null };
    }));
  protected readonly svg = computed(() => buildIconSvg(this.spec(), this.loadedFonts()));
  protected readonly preview = computed(() => { const s = this.svg(); return s ? svgDataUri(s) : null; });
  /** Fonts are in, yet the letters cannot be drawn: a character the typeface does not have. */
  protected readonly missingGlyph = computed(() => !!this.loadedFonts() && this.spec().kind === 'text' && !this.svg());
  protected readonly ink = computed(() => autoInk(this.spec().bg, this.spec().bg2));
  protected readonly customBg = computed(() => !ICON_COLORS.includes(this.spec().bg));
  protected readonly customFg = computed(() => { const fg = this.spec().fg; return fg !== null && fg !== '#ffffff' && fg !== DARK_INK; });
  protected readonly lowContrast = computed(() => {
    const s = this.spec();
    const fg = s.fg ?? this.ink();
    return Math.min(...[s.bg, s.bg2].filter((c): c is string => !!c).map((c) => contrastRatio(fg, c))) < 2.5;
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      if (!this.touched) this.spec.set(this.suggestions()[0]);
      if (!this.loadedFonts() && !this.fontsError()) void this.loadFonts();
    });
  }

  protected async loadFonts(): Promise<void> {
    this.fontsError.set(false);
    try {
      this.loadedFonts.set(await loadIconFonts());
    } catch {
      this.fontsError.set(true);
    }
  }

  protected selected(i: number): boolean {
    return SAME(this.spec(), this.suggestions()[i]);
  }

  protected pick(spec: IconSpec): void {
    this.touched = true;
    this.spec.set(spec);
  }

  protected set(patch: Partial<IconSpec>): void {
    this.touched = true;
    this.spec.update((s) => ({ ...s, ...patch }));
  }

  protected typed(el: HTMLInputElement): void {
    const text = cleanIconText(el.value);
    if (el.value !== text) el.value = text;
    if (text) this.set({ text });
  }

  protected setBg(bg: string): void {
    this.touched = true;
    this.spec.update((s) => ({ ...s, bg, bg2: s.bg2 ? shade(bg, 0.35) : null }));
  }

  protected gradient(on: boolean): void {
    this.touched = true;
    this.spec.update((s) => ({ ...s, bg2: on ? shade(s.bg, 0.35) : null }));
  }

  protected tab(active: boolean): string {
    return 'h-8 rounded-[8px] px-3 text-[12.5px] font-medium transition '
      + (active ? 'bg-card text-ink shadow-[0_1px_2px_rgba(15,23,42,0.12)]' : 'text-ink-soft hover:text-ink');
  }

  protected chip(active: boolean): string {
    return 'inline-flex h-9 items-center gap-2 rounded-[10px] border px-3 text-[12.5px] font-medium transition '
      + (active ? 'border-ink bg-card text-ink ring-1 ring-ink' : 'border-line bg-card text-ink-soft hover:border-line-strong hover:text-ink');
  }
}
