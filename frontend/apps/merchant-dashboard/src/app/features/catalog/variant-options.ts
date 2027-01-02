import { ChangeDetectionStrategy, Component, computed, input, model, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { SWATCHES, StoreIndustry, swatchFor, swatchGroupOf } from '@shopivo/shared-models';
import { ButtonComponent, icons } from '@shopivo/shared-ui';
import { OPTION_PRESETS, OptionPreset, presetsFor } from './industries';

/** `type` unset = guessed from the name (Kolor → swatches); `colors`: value → #rrggbb (set by the merchant). */
export interface OptionRow { name: string; values: string[]; type?: 'text' | 'color'; imageIds?: Record<string, string>; measurements?: Record<string, string>; colors?: Record<string, string>; }

export const MAX_OPTIONS = 3;
const MAX_VALUES = 50;
/** Options named like colours, shades, finishes or metal colours are shown as colour circles by default. */
export function isColorOption(name: string): boolean {
  return swatchGroupOf(name) !== null;
}

export function optionType(o: OptionRow): 'text' | 'color' {
  return o.type ?? (isColorOption(o.name) ? 'color' : 'text');
}

/** Colours to save: the merchant's choice, else the shared palette's for known names. */
export function optionColors(o: OptionRow, values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of values) {
    const c = o.colors?.[v] ?? swatchFor(v, o.name);
    if (c && /^#[0-9a-f]{6}$/i.test(c)) out[v] = c.toLowerCase();
  }
  return out;
}

/** Values typed or pasted as "S, M; L" become separate values (trimmed, duplicates ignored, case-insensitive). */
export function splitValues(text: string): string[] {
  return text.split(/[,;\n]/).map((v) => v.trim().replace(/\s+/g, ' ')).filter(Boolean);
}

export function mergeValues(current: string[], added: string[]): string[] {
  const seen = new Set(current.map((v) => v.toLowerCase()));
  const out = [...current];
  for (const v of added) {
    if (!seen.has(v.toLowerCase()) && out.length < MAX_VALUES) {
      seen.add(v.toLowerCase());
      out.push(v);
    }
  }
  return out;
}

/**
 * Variant options editor: selectable presets matched to the store's industry (sizes, colours, capacities…), values as
 * removable chips with an input that accepts Enter, comma or a pasted list, colour swatches, and suggestions of the
 * preset values not yet used.
 */
/** Sets that fit almost any shop, offered first when the store's industry has no sets of its own. */
const GENERAL_PRESETS = ['color', 'size', 'dimensions', 'pack'];

@Component({
  selector: 'sv-variant-options',
  imports: [LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: [`
    :host { display:block; container-type:inline-size }
    .line, .presets button, .values, .values button, .examples { display:flex; align-items:center; gap:8px }
    .line, .presets button { justify-content:space-between }
    .line, .values { flex-wrap:wrap }
    .link, h3, .presets strong, .values button { font-size:13px; font-weight:550 }
    .link { color:var(--color-primary-strong) }
    .link:hover { text-decoration:underline }
    .presets { display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); gap:8px }
    .browse { max-height:290px; overflow:auto; padding:3px }
    .presets button, .values button, .choice { border:1px solid var(--color-line); border-radius:10px; background:var(--color-card); padding:11px 14px; text-align:left }
    .presets button:disabled { opacity:.55 }
    .presets button:enabled:hover, .values button:hover { border-color:var(--color-primary) }
    .examples { margin-top:4px; min-height:18px; font-size:12px; color:var(--color-ink-muted); gap:5px; overflow-wrap:anywhere }
    i { width:15px; height:15px; border-radius:50%; border:1px solid #0002 }
    .values { margin:16px 0 }
    .values button { max-width:100%; overflow-wrap:anywhere; min-height:38px; min-width:44px; justify-content:center; padding:7px 12px }
    .values button[aria-pressed=true] { border-color:var(--color-primary); color:var(--color-primary-strong); background:var(--color-primary-soft) }
    @container (max-width:440px) { .presets { grid-template-columns:1fr } }
  `],
  template: `
    @if (!disabled() && options().length < max) {
      @if (choosing(); as preset) {
        <div class="choice" (keydown.escape)="cancel()">
          <div class="line">
            <h3>{{ preset.label }}</h3>
            <button type="button" class="link" (click)="toggleAllValues(preset)">
              {{ selected().length === preset.values.length ? 'Odznacz wszystkie' : 'Zaznacz wszystkie' }}
            </button>
          </div>
          <div class="values" role="group" [attr.aria-label]="preset.name">
            @for (value of preset.values; track value) {
              <button type="button" [attr.aria-pressed]="selected().includes(value)" (click)="toggleValue(value)">
                @if (previewColor(preset, value); as color) {<i [style.background]="color"></i>}
                {{ value }}
                @if (selected().includes(value)) {<svg [lucideIcon]="icons.check" [size]="14" />}
              </button>
            }
          </div>
          <div class="line border-t border-line pt-3">
            <span class="text-[13px]" role="status" [class.text-danger-ink]="total() > limit()">
              @if (total() > limit()) {Za dużo wariantów ({{ total() }}). Limit wynosi {{ limit() }}.}
              @else if (selected().length) {Liczba wariantów po dodaniu <strong>{{ total() }}</strong>}
              @else {Wybierz dostępne wartości}
            </span>
            <div class="flex gap-2">
              <button sv-button type="button" size="sm" variant="ghost" (click)="cancel()">Anuluj</button>
              <button sv-button type="button" size="sm" [disabled]="!selected().length || total() > limit()" (click)="addPreset(preset)">Dodaj opcję</button>
            </div>
          </div>
        </div>
      } @else if (options().length && !adding()) {
        <button type="button" class="link inline-flex items-center gap-1" (click)="adding.set(true)">
          <svg [lucideIcon]="icons.plus" [size]="15" />Dodaj kolejną opcję
        </button>
      } @else {
        <div class="line mb-3">
          <h3>{{ options().length ? 'Dodaj kolejną opcję' : 'Wybierz cechę produktu' }}</h3>
          @if (options().length) {<button type="button" class="link" (click)="cancel()">Anuluj</button>}
          <button type="button" class="link inline-flex items-center gap-1" (click)="addCustom()"><svg [lucideIcon]="icons.plus" [size]="14" />Własna opcja</button>
        </div>
        @if (showAll()) {
          <input class="sv-input mb-3" type="search" placeholder="Szukaj po nazwie lub wartości" aria-label="Szukaj gotowego zestawu"
            [value]="filter()" (input)="filter.set($any($event.target).value)" />
        }
        <div class="presets" [class.browse]="showAll()">
          @for (p of visible(); track p.id) {
            <button type="button" [disabled]="used(p)" (click)="choose(p)" [attr.aria-label]="'Wybierz opcję: ' + p.label">
              <span class="min-w-0">
                <strong>{{ p.label }}</strong>
                <span class="examples" aria-hidden="true">
                  @if (previewColor(p, p.values[0])) {
                    @for (v of p.values.slice(0, 5); track v) {<i [style.background]="previewColor(p, v)"></i>}
                  } @else { {{ p.values.slice(0, 5).join(' · ') }}{{ p.values.length > 5 ? ' …' : '' }} }
                </span>
              </span>
              <svg [lucideIcon]="used(p) ? icons.check : icons.chevronRight" [size]="15" class="shrink-0 text-ink-muted" />
            </button>
          } @empty {
            <p class="col-span-full py-2 text-[13px] text-ink-muted">Brak wyników. Możesz dodać własną opcję.</p>
          }
        </div>
        @if (more().length) {
          <button type="button" class="link mt-3 inline-flex items-center gap-1" [attr.aria-expanded]="showAll()" (click)="toggleAll()">
            {{ showAll() ? 'Pokaż mniej' : 'Wszystkie zestawy (' + (quick().length + more().length) + ')' }}
            <svg [lucideIcon]="showAll() ? icons.chevronUp : icons.chevronDown" [size]="14" />
          </button>
        }
      }
    }

    <div class="mt-3 space-y-3">
      @for (o of options(); track $index; let i = $index) {
        <fieldset class="rounded-[10px] border border-line p-3" [disabled]="disabled()">
          <legend class="sr-only">Opcja {{ i + 1 }}</legend>
          <div class="flex flex-wrap items-center gap-2">
            <input class="sv-input !h-9 min-w-0 max-w-[220px] font-medium" [id]="'opt-name-' + i" maxlength="40" placeholder="Nazwa, np. Rozmiar" list="sv-option-names"
              [attr.aria-label]="'Nazwa opcji ' + (i + 1)" [value]="o.name" (input)="rename(i, $any($event.target).value)" />
            <span class="flex-1"></span>
            <div class="inline-flex rounded-[8px] border border-line p-0.5 text-[12px]" role="group" [attr.aria-label]="'Wygląd w sklepie: ' + (o.name || 'opcja ' + (i + 1))">
              <button type="button" class="rounded-[6px] px-2.5 py-1" [class]="isColor(o) ? 'text-ink-muted hover:text-ink' : 'bg-canvas font-medium text-ink'"
                [attr.aria-pressed]="!isColor(o)" (click)="setType(i, 'text')" title="W sklepie: przyciski z wartością, np. S M L">Przyciski</button>
              <button type="button" class="rounded-[6px] px-2.5 py-1" [class]="isColor(o) ? 'bg-canvas font-medium text-ink' : 'text-ink-muted hover:text-ink'"
                [attr.aria-pressed]="isColor(o)" (click)="setType(i, 'color')" title="W sklepie: kółka w kolorze wartości">Kolory</button>
            </div>
            <button sv-button type="button" variant="ghost" size="icon" [attr.aria-label]="'Usuń opcję ' + (o.name || i + 1)" (click)="remove(i)">
              <svg [lucideIcon]="icons.trash" /></button>
          </div>
          <div class="mt-2 flex min-h-10 flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-card px-2 py-1.5 focus-within:border-primary focus-within:shadow-[0_0_0_3px_var(--color-primary-soft)]">
            @for (v of o.values; track v; let j = $index) {
              <span class="inline-flex max-w-full items-center gap-1.5 [overflow-wrap:anywhere] rounded-[6px] bg-canvas py-0.5 pl-2 pr-1 text-[13px] text-ink">
                @if (isColor(o)) {
                  <label class="relative inline-flex cursor-pointer" [title]="'Zmień kolor: ' + v">
                    <span class="size-3.5 rounded-full border border-black/15" [style.background]="colorCss(o, v) ?? 'transparent'"
                      [class.border-dashed]="!colorCss(o, v)" aria-hidden="true"></span>
                    <input type="color" class="absolute inset-0 size-full cursor-pointer opacity-0" [value]="colorHex(o, v)"
                      [attr.aria-label]="'Kolor wartości ' + v" (change)="setColor(i, v, $any($event.target).value)" />
                  </label>
                }
                {{ v }}
                <button type="button" class="rounded-[4px] p-0.5 text-ink-muted hover:bg-line hover:text-ink" [attr.aria-label]="'Usuń wartość ' + v" (click)="removeValue(i, j)">
                  <svg [lucideIcon]="icons.close" [size]="12" /></button>
              </span>
            }
            <input class="h-7 min-w-0 w-36 flex-1 border-0 bg-transparent px-1 text-[13px] outline-none placeholder:text-ink-muted" [id]="'opt-values-' + i"
              [attr.aria-label]="'Dodaj wartość opcji ' + (o.name || i + 1)" [placeholder]="o.values.length ? 'Dodaj…' : 'Wpisz wartość i naciśnij Enter, np. S, M, L'"
              (keydown)="valueKey($event, i)" (paste)="paste($event, i)" (blur)="commit($any($event.target), i)" />
          </div>
          @if (suggestions(o); as sug) {
            @if (sug.length) {
              <details class="mt-2 text-[12px]">
                <summary class="cursor-pointer text-ink-muted hover:text-ink">Podpowiedzi</summary>
                <div class="mt-2 flex flex-wrap items-center gap-1.5">
                  @for (s of sug; track s) {
                  <button type="button" class="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-ink-soft hover:border-field-hover hover:text-ink"
                    (click)="addValues(i, [s])">
                    @if (isColor(o) && swatch(s, o); as sw) {<span class="size-2.5 rounded-full border border-black/10" [style.background]="sw" aria-hidden="true"></span>}
                    {{ s }}</button>
                }
                </div>
              </details>
            }
          }
        </fieldset>
      }
    </div>
    <datalist id="sv-option-names">
      @for (n of optionNames; track n) {<option [value]="n"></option>}
    </datalist>
  `,
})
export class VariantOptionsComponent {
  protected readonly icons = icons;
  protected readonly max = MAX_OPTIONS;
  readonly options = model<OptionRow[]>([]);
  /** Store industries (primary first) — their presets are suggested first. */
  readonly industry = input<StoreIndustry | StoreIndustry[] | null>(null);
  readonly disabled = input(false);
  protected readonly presets = computed(() => presetsFor(this.industry()));
  /** Chips shown right away: the industry's sets, or the first general ones when the industry has none. */
  protected readonly quick = computed(() => {
    const p = this.presets();
    return p.suggested.length ? p.suggested : GENERAL_PRESETS.map((id) => p.other.find((o) => o.id === id)).filter((o): o is OptionPreset => !!o);
  });
  protected readonly more = computed(() => { const p = this.presets(), shown = new Set(this.quick().map((o) => o.id)); return p.other.filter((o) => !shown.has(o.id)); });
  protected readonly optionNames = [...new Set(OPTION_PRESETS.map((p) => p.name))];
  protected readonly showAll = signal(false);
  protected readonly filter = signal('');

  /** The industry's sets; with "Więcej" all sets (searchable by label, name or value). */
  protected readonly visible = computed(() => {
    if (!this.showAll()) return this.quick();
    const q = this.filter().trim().toLowerCase();
    const all = [...this.quick(), ...this.more()];
    return q ? all.filter((p) => [p.label, p.name, ...p.values].some((t) => t.toLowerCase().includes(q))) : all;
  });

  protected toggleAll(): void {
    this.showAll.set(!this.showAll());
    this.filter.set('');
  }

  protected previewColor(p: OptionPreset, value: string): string | null {
    return isColorOption(p.name) ? swatchFor(value, p.name) : null;
  }

  protected isColor(o: OptionRow): boolean {
    return optionType(o) === 'color';
  }

  /** The swatch of a value: the merchant's colour, else the palette's; null = not set yet (dashed circle). */
  protected colorCss(o: OptionRow, value: string): string | null {
    const c = o.colors?.[value];
    return c && c.startsWith('#') ? c : swatchFor(value, o.name);
  }

  protected colorHex(o: OptionRow, value: string): string {
    return this.colorCss(o, value) ?? '#888888';
  }

  protected setType(i: number, type: 'text' | 'color'): void {
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, type } : o)));
  }

  protected setColor(i: number, value: string, color: string): void {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, colors: { ...(o.colors ?? {}), [value]: color.toLowerCase() } } : o)));
  }

  protected swatch(value: string, o: OptionRow): string | null {
    return swatchFor(value, o.name);
  }

  protected used(p: OptionPreset): boolean {
    return this.options().some((o) => o.name.trim().toLowerCase() === p.name.toLowerCase());
  }

  /** Values from presets with the same option name (and the colour palette) that are not used yet. */
  protected suggestions(o: OptionRow): string[] {
    const name = o.name.trim().toLowerCase();
    if (!name) return [];
    const pool = optionType(o) === 'color' ? Object.keys(SWATCHES[swatchGroupOf(o.name) ?? 'color'])
      : [...new Set(this.orderedPresets().filter((p) => p.name.toLowerCase() === name).flatMap((p) => p.values))];
    const have = new Set(o.values.map((v) => v.toLowerCase()));
    return pool.filter((v) => !have.has(v.toLowerCase())).slice(0, 16);
  }

  private orderedPresets(): OptionPreset[] {
    return [...this.presets().suggested, ...this.presets().other];
  }

  readonly limit = input(100);
  protected readonly adding = signal(false);
  protected readonly choosing = signal<OptionPreset | null>(null);
  protected readonly selected = signal<string[]>([]);
  protected readonly total = computed(() => this.options().reduce((n, o) => n * Math.max(o.values.length, 1), this.selected().length));

  protected choose(p: OptionPreset): void {
    this.selected.set([]);
    this.choosing.set(p);
  }

  protected cancel(): void {
    this.choosing.set(null);
    this.adding.set(false);
    this.showAll.set(false);
    this.filter.set('');
    this.selected.set([]);
  }

  protected toggleValue(value: string): void {
    this.selected.update(values => values.includes(value) ? values.filter(v => v !== value) : [...values, value]);
  }

  protected toggleAllValues(p: OptionPreset): void {
    this.selected.set(this.selected().length === p.values.length ? [] : [...p.values]);
  }

  protected addPreset(p: OptionPreset): void {
    if (this.options().length >= MAX_OPTIONS) return;
    if (!this.selected().length || this.total() > this.limit() || this.used(p)) return;
    const values = p.values.filter(v => this.selected().includes(v));
    this.cancel();
    this.options.set([...this.options(), { name: p.name, values, type: isColorOption(p.name) ? 'color' : 'text' }]);
  }

  protected addCustom(): void {
    if (this.options().length >= MAX_OPTIONS) return;
    this.cancel();
    this.options.set([...this.options(), { name: '', values: [] }]);
    queueMicrotask(() => document.getElementById('opt-name-' + (this.options().length - 1))?.focus());
  }

  protected remove(i: number): void {
    this.options.set(this.options().filter((_, j) => j !== i));
  }

  protected rename(i: number, name: string): void {
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, name } : o)));
  }

  protected addValues(i: number, values: string[]): void {
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, values: mergeValues(o.values, values) } : o)));
  }

  protected removeValue(i: number, j: number): void {
    this.options.set(this.options().map((o, k) => (k === i ? { ...o, values: o.values.filter((_, m) => m !== j) } : o)));
  }

  protected valueKey(e: KeyboardEvent, i: number): void {
    const el = e.target as HTMLInputElement;
    if (e.key === 'Enter' || e.key === ',' || e.key === ';') {
      e.preventDefault();
      this.commit(el, i);
    } else if (e.key === 'Backspace' && !el.value && this.options()[i].values.length) {
      this.removeValue(i, this.options()[i].values.length - 1);
    }
  }

  protected paste(e: ClipboardEvent, i: number): void {
    const text = e.clipboardData?.getData('text') ?? '';
    if (!/[,;\n]/.test(text)) return;
    e.preventDefault();
    this.addValues(i, splitValues(text));
  }

  protected commit(el: HTMLInputElement, i: number): void {
    const values = splitValues(el.value);
    el.value = '';
    if (values.length) this.addValues(i, values);
  }
}
