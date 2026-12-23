import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, SavedView, SavedViewList, SavedViewsApi } from '@shopivo/api-client';
import { ButtonComponent, DialogComponent, MenuComponent, MenuItemComponent, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../features/store/store-context';

/** Filters without empty values, so "status: ''" and no status compare equal. */
export function cleanFilters(filters: Record<string, string | null | undefined>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(filters)) {
    const value = (v ?? '').trim();
    if (value) out[k] = value;
  }
  return out;
}

function same(a: Record<string, string>, b: Record<string, string>): boolean {
  const keys = Object.keys(a);
  return keys.length === Object.keys(b).length && keys.every(k => a[k] === b[k]);
}

/**
 * Saved views above a list: the store's named filter sets as buttons, "Zapisz widok" for the filters set now, and
 * saving changes back into the view that was opened. Shown only when there are views or filters.
 */
@Component({
  selector: 'sv-saved-views',
  imports: [FormsModule, LucideDynamicIcon, ButtonComponent, DialogComponent, MenuComponent, MenuItemComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (views().length || hasFilters()) {
      <div class="flex flex-wrap items-center gap-2 px-4 pb-3" role="group" aria-label="Zapisane widoki">
        @for (v of views(); track v.id) {
          <span class="inline-flex items-center">
            <button type="button" sv-button size="sm" variant="secondary" [attr.aria-pressed]="active()?.id === v.id" (click)="open(v)">{{ v.name }}</button>
            @if (active()?.id === v.id) {
              <sv-menu [label]="'Opcje widoku ' + v.name" triggerClass="ml-0.5 grid size-8 place-items-center rounded-full text-ink-muted hover:bg-hover hover:text-ink">
                <svg menu-trigger [lucideIcon]="icons.more" [size]="16" />
                <button sv-menu-item type="button" (click)="startRename(v)"><svg [lucideIcon]="icons.pencil" />Zmień nazwę</button>
                <button sv-menu-item type="button" (click)="remove(v)"><svg [lucideIcon]="icons.trash" />Usuń widok</button>
              </sv-menu>
            }
          </span>
        }
        @if (edited(); as v) {
          <button type="button" class="sv-link text-[13px]" [disabled]="busy()" (click)="saveInto(v)">Zapisz zmiany w widoku „{{ v.name }}”</button>
        } @else if (hasFilters() && !active()) {
          <button type="button" sv-button size="sm" variant="ghost" [disabled]="busy()" (click)="startCreate()">
            <svg [lucideIcon]="icons.plus" [size]="15" />Zapisz widok</button>
        }
      </div>
    }

    <sv-dialog [heading]="renaming() ? 'Zmień nazwę widoku' : 'Zapisz widok'" [open]="naming()" (closed)="naming.set(false)">
      <form id="view-form" (ngSubmit)="submitName()">
        <label for="view-name" class="sv-label">Nazwa</label>
        <input id="view-name" name="name" class="sv-input mt-1.5" maxlength="40" autocomplete="off" placeholder="np. Pobranie, Do wysłania"
          [ngModel]="name()" (ngModelChange)="name.set($event)" />
        @if (!renaming()) {
          <p class="sv-hint-text mt-1.5">Widok zapamięta bieżące filtry i wyszukiwanie. Zobaczy go cały zespół sklepu.</p>
        }
        @if (error(); as e) {<p class="sv-error-text mt-1.5" role="alert">{{ e }}</p>}
      </form>
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="naming.set(false)">Anuluj</button>
        <button sv-button type="submit" form="view-form" [loading]="busy()" [disabled]="!name().trim()">Zapisz</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class SavedViewsComponent {
  private readonly api = inject(SavedViewsApi);
  private readonly ctx = inject(StoreContext);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;

  readonly list = input.required<SavedViewList>();
  /** The filters set on the list now (empty values are ignored). */
  readonly current = input.required<Record<string, string | null | undefined>>();
  /** Set these filters on the list (others cleared). */
  readonly apply = output<Record<string, string>>();

  private readonly resource = rxResource({
    params: () => ({ t: this.ctx.tenantId(), list: this.list() }),
    stream: ({ params }) => this.api.list(params.t, params.list),
  });
  protected readonly views = computed(() => this.resource.value() ?? []);
  private readonly filters = computed(() => cleanFilters(this.current()));
  protected readonly hasFilters = computed(() => Object.keys(this.filters()).length > 0);
  /** The view opened last, as long as the list still shows it or a change of it. */
  private readonly openedId = signal<string | null>(null);
  protected readonly active = computed(() => this.views().find(v => same(v.filters, this.filters())) ?? null);
  protected readonly edited = computed(() => {
    const opened = this.views().find(v => v.id === this.openedId());
    return opened && !this.active() && this.hasFilters() ? opened : null;
  });

  protected readonly naming = signal(false);
  protected readonly renaming = signal<SavedView | null>(null);
  protected readonly name = signal('');
  protected readonly error = signal<string | null>(null);
  protected readonly busy = signal(false);

  protected open(v: SavedView): void {
    this.openedId.set(v.id);
    this.apply.emit(this.active()?.id === v.id ? {} : { ...v.filters });
  }

  protected startCreate(): void {
    this.renaming.set(null);
    this.name.set('');
    this.error.set(null);
    this.naming.set(true);
  }

  protected startRename(v: SavedView): void {
    this.renaming.set(v);
    this.name.set(v.name);
    this.error.set(null);
    this.naming.set(true);
  }

  protected async submitName(): Promise<void> {
    if (this.busy() || !this.name().trim()) return;
    this.busy.set(true);
    this.error.set(null);
    try {
      const renaming = this.renaming();
      const t = this.ctx.tenantId();
      const saved = renaming
        ? await firstValueFrom(this.api.update(t, this.list(), renaming.id, this.name(), renaming.filters))
        : await firstValueFrom(this.api.create(t, this.list(), this.name(), this.filters()));
      this.openedId.set(saved.id);
      this.naming.set(false);
      this.toast.success(renaming ? 'Zmieniono nazwę widoku.' : `Zapisano widok „${saved.name}”.`);
      this.resource.reload();
    } catch (e) {
      this.error.set(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async saveInto(v: SavedView): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.update(this.ctx.tenantId(), this.list(), v.id, v.name, this.filters()));
      this.toast.success(`Zapisano zmiany w widoku „${v.name}”.`);
      this.resource.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async remove(v: SavedView): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.remove(this.ctx.tenantId(), this.list(), v.id));
      this.toast.success(`Usunięto widok „${v.name}”.`);
      this.openedId.set(null);
      this.resource.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
