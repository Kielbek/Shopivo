import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi } from '@shopivo/api-client';
import { BlogCategory } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, DialogComponent, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/** 1 wpis, 2–4 wpisy, 5+ wpisów (12–14 wpisów). */
export function postsLabel(n: number): string {
  const tens = n % 100, ones = n % 10;
  return `${n} ${n === 1 ? 'wpis' : ones >= 2 && ones <= 4 && (tens < 12 || tens > 14) ? 'wpisy' : 'wpisów'}`;
}

/** What changed in the categories, so the page reloads only what it shows. */
export type CategoryChange = 'added' | 'renamed' | 'removed' | 'moved';

/**
 * "Kategorie bloga" dialog: add, rename, reorder and delete blog categories. Used on the post list and in the post
 * editor; the page owns the category list and reloads it on `changed`.
 */
@Component({
  selector: 'sv-blog-categories',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, LucideDynamicIcon, AlertComponent, ButtonComponent, DialogComponent],
  template: `
    <sv-dialog heading="Kategorie bloga" [open]="open()" [width]="560" (closed)="close()">
      <p class="text-[13px] text-ink-soft">Kategorie porządkują wpisy — klienci filtrują po nich listę na blogu. Pokazujemy tylko te, w których są opublikowane wpisy.</p>
      @if (error(); as e) {<sv-alert tone="error" class="mt-3">{{ e }}</sv-alert>}
      @if (categories()?.length) {
        <ul class="mt-4 divide-y divide-line rounded-[10px] border border-line">
          @for (c of categories()!; track c.id; let i = $index, last = $last) {
            <li class="flex min-h-12 items-center gap-2 px-3 py-2">
              @if (editing() === c.id) {
                <label class="sr-only" [for]="'cat-' + c.id">Nazwa kategorii</label>
                <input [id]="'cat-' + c.id" class="sv-input !h-8 flex-1" maxlength="60" [(ngModel)]="editName" (keydown.enter)="rename(c)" (keydown.escape)="editing.set(null)" />
                <button sv-button size="sm" [loading]="busy()" (click)="rename(c)">Zapisz</button>
                <button sv-button size="sm" variant="ghost" (click)="editing.set(null)">Anuluj</button>
              } @else if (deleting() === c.id) {
                <span class="min-w-0 flex-1 text-[13px] text-ink">Usunąć „{{ c.name }}”?@if (c.posts) { <span class="text-ink-muted">Wpisy ({{ c.posts }}) zostaną bez kategorii.</span>}</span>
                <button sv-button size="sm" variant="danger" [loading]="busy()" (click)="remove(c)">Usuń</button>
                <button sv-button size="sm" variant="ghost" (click)="deleting.set(null)">Anuluj</button>
              } @else {
                <span class="min-w-0 flex-1 truncate text-[13.5px] text-ink">{{ c.name }} <span class="text-[12px] text-ink-muted">· {{ label(c.posts) }}</span></span>
                @if (canWrite()) {
                  <button sv-button size="icon" variant="ghost" [disabled]="i === 0 || busy()" [attr.aria-label]="'Przesuń wyżej: ' + c.name" (click)="move(i, -1)"><svg [lucideIcon]="icons.chevronUp" /></button>
                  <button sv-button size="icon" variant="ghost" [disabled]="last || busy()" [attr.aria-label]="'Przesuń niżej: ' + c.name" (click)="move(i, 1)"><svg [lucideIcon]="icons.chevronDown" /></button>
                  <button sv-button size="icon" variant="ghost" [attr.aria-label]="'Zmień nazwę: ' + c.name" (click)="startEdit(c)"><svg [lucideIcon]="icons.pencil" /></button>
                  <button sv-button size="icon" variant="ghost" class="!text-danger-ink" [attr.aria-label]="'Usuń: ' + c.name" (click)="startDelete(c)"><svg [lucideIcon]="icons.trash" /></button>
                }
              }
            </li>
          }
        </ul>
      } @else if (!loading()) {
        <p class="mt-4 rounded-[10px] bg-canvas px-4 py-5 text-center text-[13px] text-ink-muted">Nie masz jeszcze kategorii. Dodaj pierwszą, np. „Poradniki” albo „Nowości”.</p>
      }
      @if (canWrite()) {
        <form class="mt-4 flex gap-2" (ngSubmit)="add()">
          <label class="sr-only" for="cat-new">Nowa kategoria</label>
          <input id="cat-new" name="newCategory" class="sv-input flex-1" maxlength="60" placeholder="Nazwa nowej kategorii" [(ngModel)]="newName" />
          <button sv-button type="submit" variant="secondary" [loading]="busy() && !editing() && !deleting()" [disabled]="!newName.trim()"><svg [lucideIcon]="icons.plus" />Dodaj</button>
        </form>
      }
      <ng-container dialog-actions>
        <button sv-button type="button" (click)="close()">Gotowe</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class BlogCategoriesComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;

  readonly open = input(false);
  readonly categories = input<BlogCategory[] | undefined>();
  readonly loading = input(false);
  readonly canWrite = input(false);
  readonly closed = output<void>();
  readonly changed = output<{ change: CategoryChange; id: string }>();

  protected readonly editing = signal<string | null>(null);
  protected readonly deleting = signal<string | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal<string | null>(null);
  protected newName = '';
  protected editName = '';
  protected readonly label = postsLabel;

  protected close(): void {
    this.editing.set(null);
    this.deleting.set(null);
    this.error.set(null);
    this.closed.emit();
  }

  protected startEdit(c: BlogCategory): void {
    this.deleting.set(null);
    this.editName = c.name;
    this.editing.set(c.id);
  }

  protected startDelete(c: BlogCategory): void {
    this.editing.set(null);
    this.deleting.set(c.id);
  }

  private async run(action: () => Promise<unknown>, done: string): Promise<boolean> {
    this.error.set(null);
    this.busy.set(true);
    try {
      await action();
      this.toast.success(done);
      return true;
    } catch (e) {
      this.error.set(ApiError.from(e).message);
      return false;
    } finally {
      this.busy.set(false);
    }
  }

  protected async add(): Promise<void> {
    const name = this.newName.trim();
    if (!name) return;
    let id = '';
    if (await this.run(async () => (id = (await firstValueFrom(this.api.createBlogCategory(this.ctx.tenantId(), name))).id), 'Dodano kategorię.')) {
      this.newName = '';
      this.changed.emit({ change: 'added', id });
    }
  }

  protected async rename(c: BlogCategory): Promise<void> {
    const name = this.editName.trim();
    if (!name || name === c.name) {
      this.editing.set(null);
      return;
    }
    if (await this.run(() => firstValueFrom(this.api.renameBlogCategory(this.ctx.tenantId(), c.id, name)), 'Zmieniono nazwę.')) {
      this.editing.set(null);
      this.changed.emit({ change: 'renamed', id: c.id });
    }
  }

  protected async remove(c: BlogCategory): Promise<void> {
    if (await this.run(() => firstValueFrom(this.api.deleteBlogCategory(this.ctx.tenantId(), c.id)), `Usunięto kategorię „${c.name}”.`)) {
      this.deleting.set(null);
      this.changed.emit({ change: 'removed', id: c.id });
    }
  }

  protected async move(i: number, by: number): Promise<void> {
    const ids = (this.categories() ?? []).map((c) => c.id);
    const j = i + by;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    if (await this.run(() => firstValueFrom(this.api.reorderBlogCategories(this.ctx.tenantId(), ids)), 'Zmieniono kolejność.')) {
      this.changed.emit({ change: 'moved', id: ids[j] });
    }
  }
}
