import { ChangeDetectionStrategy, Component, computed, input, model } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { StoreIndustry } from '@shopivo/shared-models';
import { ButtonComponent, icons } from '@shopivo/shared-ui';
import { COLOR_SWATCHES, OPTION_PRESETS, OptionPreset, presetsFor } from './industries';

/** `type` unset = guessed from the name (Kolor → swatches); `colors`: value → #rrggbb or "multi" (set by the merchant). */
export interface OptionRow { name: string; values: string[]; type?: 'text' | 'color'; colors?: Record<string, string>; }

export const MAX_OPTIONS = 3;
const MAX_VALUES = 50;
const COLOR_NAMES = ['kolor', 'barwa', 'kolor ramy', 'kolor obudowy'];

export function isColorOption(name: string): boolean {
  return COLOR_NAMES.includes(name.trim().toLowerCase());
}

export function optionType(o: OptionRow): 'text' | 'color' {
  return o.type ?? (isColorOption(o.name) ? 'color' : 'text');
}

/** A palette colour for a known colour name: #rrggbb, "multi" for "Wielokolorowy", null when unknown. */
export function paletteColor(value: string): string | null {
  const c = COLOR_SWATCHES[value] ?? Object.entries(COLOR_SWATCHES).find(([k]) => k.toLowerCase() === value.toLowerCase())?.[1] ?? null;
  return c === null ? null : c.startsWith('#') ? c : 'multi';
}

/** Colours to save: the merchant's choice, else the palette's for known names. */
export function optionColors(o: OptionRow, values: string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const v of values) {
    const c = o.colors?.[v] ?? paletteColor(v);
    if (c && /^(#[0-9a-f]{6}|multi)$/i.test(c)) out[v] = c.toLowerCase();
  }
  return out;
}

const MULTI_CSS = 'conic-gradient(#dc2626, #facc15, #16a34a, #2563eb, #7c3aed, #dc2626)';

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
 * Variant options editor: one-click presets matched to the store's industry (sizes, colours, capacities…), values as
 * removable chips with an input that accepts Enter, comma or a pasted list, colour swatches, and suggestions of the
 * preset values not yet used.
 */
/** Sets that fit almost any shop, offered first when the store's industry has no sets of its own. */
const GENERAL_PRESETS = ['color', 'size', 'dimensions', 'pack'];

@Component({
  selector: 'sv-variant-options',
  imports: [LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!disabled() && options().length < max) {
      <div class="rounded-[10px] bg-canvas p-3">
        <p class="text-[12px] font-medium text-ink-soft">{{ options().length ? 'Dodaj kolejną opcję' : 'Dodaj opcję — gotowy zestaw albo własną:' }}</p>
        <div class="mt-2 flex flex-wrap gap-1.5">
          @for (p of quick(); track p.id) {
            @if (!used(p)) {
              <button type="button" class="inline-flex items-center gap-1 rounded-full border border-line bg-card px-2.5 py-1 text-[12px] text-ink transition-colors hover:border-primary hover:text-primary-strong"
                (click)="addPreset(p)"><svg [lucideIcon]="icons.plus" [size]="12" />{{ p.label }}</button>
            }
          }
          <button type="button" class="inline-flex items-center gap-1 rounded-full border border-dashed border-line-strong px-2.5 py-1 text-[12px] text-ink-soft hover:border-primary hover:text-primary-strong"
            (click)="addCustom()"><svg [lucideIcon]="icons.plus" [size]="12" />Własna opcja</button>
        </div>
        @if (more().length) {
        <details class="mt-2 text-[12px]">
          <summary class="cursor-pointer text-ink-muted hover:text-ink">Więcej gotowych zestawów</summary>
          <div class="mt-2 flex flex-wrap gap-1.5">
            @for (p of more(); track p.id) {
              @if (!used(p)) {
                <button type="button" class="rounded-full border border-line bg-card px-2.5 py-1 text-[12px] text-ink-soft hover:border-primary hover:text-primary-strong"
                  (click)="addPreset(p)">{{ p.label }}</button>
              }
            }
          </div>
        </details>
        }
      </div>
    }

    <div class="mt-3 space-y-3">
      @for (o of options(); track $index; let i = $index) {
        <fieldset class="rounded-[10px] border border-line p-3" [disabled]="disabled()">
          <legend class="sr-only">Opcja {{ i + 1 }}</legend>
          <div class="flex items-center gap-2">
            <input class="sv-input !h-9 max-w-[220px] font-medium" [id]="'opt-name-' + i" maxlength="40" placeholder="Nazwa, np. Rozmiar" list="sv-option-names"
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
          <div class="mt-2 flex min-h-10 flex-wrap items-center gap-1.5 rounded-[var(--radius-control)] border border-line-strong bg-card px-2 py-1.5
            focus-within:border-primary focus-within:shadow-[0_0_0_3px_var(--color-primary-soft)]">
            @for (v of o.values; track v; let j = $index) {
              <span class="inline-flex items-center gap-1.5 rounded-[6px] bg-canvas py-0.5 pl-2 pr-1 text-[13px] text-ink">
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
            <input class="h-7 min-w-[140px] flex-1 border-0 bg-transparent px-1 text-[13px] outline-none placeholder:text-ink-muted" [id]="'opt-values-' + i"
              [attr.aria-label]="'Dodaj wartość opcji ' + (o.name || i + 1)" [placeholder]="o.values.length ? 'Dodaj…' : 'Wpisz wartość i naciśnij Enter, np. S, M, L'"
              (keydown)="valueKey($event, i)" (paste)="paste($event, i)" (blur)="commit($any($event.target), i)" />
          </div>
          @if (suggestions(o); as sug) {
            @if (sug.length) {
              <div class="mt-2 flex flex-wrap items-center gap-1.5 text-[12px]">
                <span class="text-ink-muted">Podpowiedzi:</span>
                @for (s of sug; track s) {
                  <button type="button" class="inline-flex items-center gap-1 rounded-full border border-line px-2 py-0.5 text-ink-soft hover:border-primary hover:text-primary-strong"
                    (click)="addValues(i, [s])">
                    @if (isColor(o) && swatch(s); as sw) {<span class="size-2.5 rounded-full border border-black/10" [style.background]="sw" aria-hidden="true"></span>}
                    {{ s }}</button>
                }
              </div>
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

  protected isColor(o: OptionRow): boolean {
    return optionType(o) === 'color';
  }

  /** The swatch of a value: the merchant's colour, else the palette's; null = not set yet (dashed circle). */
  protected colorCss(o: OptionRow, value: string): string | null {
    const c = o.colors?.[value] ?? paletteColor(value);
    return c === 'multi' ? MULTI_CSS : c;
  }

  protected colorHex(o: OptionRow, value: string): string {
    const c = o.colors?.[value] ?? paletteColor(value);
    return c && c.startsWith('#') ? c : '#888888';
  }

  protected setType(i: number, type: 'text' | 'color'): void {
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, type } : o)));
  }

  protected setColor(i: number, value: string, color: string): void {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    this.options.set(this.options().map((o, j) => (j === i ? { ...o, colors: { ...(o.colors ?? {}), [value]: color.toLowerCase() } } : o)));
  }

  protected swatch(value: string): string | null {
    return COLOR_SWATCHES[value] ?? Object.entries(COLOR_SWATCHES).find(([k]) => k.toLowerCase() === value.toLowerCase())?.[1] ?? null;
  }

  protected used(p: OptionPreset): boolean {
    return this.options().some((o) => o.name.trim().toLowerCase() === p.name.toLowerCase());
  }

  /** Values from presets with the same option name (and the colour palette) that are not used yet. */
  protected suggestions(o: OptionRow): string[] {
    const name = o.name.trim().toLowerCase();
    if (!name) return [];
    const pool = optionType(o) === 'color' ? Object.keys(COLOR_SWATCHES)
      : [...new Set(this.orderedPresets().filter((p) => p.name.toLowerCase() === name).flatMap((p) => p.values))];
    const have = new Set(o.values.map((v) => v.toLowerCase()));
    return pool.filter((v) => !have.has(v.toLowerCase())).slice(0, 16);
  }

  private orderedPresets(): OptionPreset[] {
    return [...this.presets().suggested, ...this.presets().other];
  }

  protected addPreset(p: OptionPreset): void {
    if (this.options().length >= MAX_OPTIONS) return;
    this.options.set([...this.options(), { name: p.name, values: [...p.values], type: isColorOption(p.name) ? 'color' : 'text' }]);
  }

  protected addCustom(): void {
    if (this.options().length >= MAX_OPTIONS) return;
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
