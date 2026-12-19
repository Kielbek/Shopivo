import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, CatalogApi, type SoldOutDisplay } from '@shopivo/api-client';
import { ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

/** Ustawienie sklepu: gdzie pokazywać wyprzedane produkty. Zapisuje się od razu po wyborze. */
@Component({
  selector: 'sv-sold-out-setting',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (savingDisplay()) {<p class="sr-only" aria-live="polite">Zapisywanie…</p>}
    <div class="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Wyprzedane produkty w sklepie">
      @for (o of soldOutOptions; track o.id) {
        @let on = soldOut() === o.id;
        <label class="relative flex flex-col overflow-hidden rounded-[12px] border bg-white transition-[border-color,box-shadow] has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary-ring"
          [class]="on ? 'border-primary shadow-[0_0_0_1px_var(--color-primary)]' : canWrite ? 'border-line hover:border-line-strong' : 'border-line'"
          [class.cursor-pointer]="canWrite" [class.opacity-60]="!canWrite">
          <input type="radio" name="soldOut" class="sr-only" [value]="o.id" [checked]="on" [disabled]="!canWrite || savingDisplay()"
            (change)="saveSoldOut(o.id)" />
          <span class="grid grid-cols-4 gap-1.5 border-b border-line px-4 py-3.5 transition-colors" aria-hidden="true"
            [class]="on ? 'bg-primary-soft' : 'bg-canvas'">
            @for (t of o.preview; track $index) {
              @if (t === 'gone') {
                <span class="aspect-[4/3] rounded-[5px] border border-dashed sm:aspect-[3/4] border-line-strong"></span>
              } @else {
                <span class="relative flex aspect-[4/3] flex-col sm:aspect-[3/4] overflow-hidden rounded-[5px] border border-line bg-white">
                  <span class="m-[3px] flex-1 rounded-[3px]" [class]="t === 'sold' ? 'bg-line/50' : 'bg-line'"></span>
                  <span class="mx-[3px] mb-[3px] h-[3px] w-2/3 rounded-full" [class]="t === 'sold' ? 'bg-line' : 'bg-line-strong'"></span>
                  @if (t === 'sold') {
                    <span class="absolute left-[3px] top-[3px] h-[5px] w-[55%] rounded-[2px] bg-ink"></span>
                  }
                </span>
              }
            }
          </span>
          <span class="flex flex-1 items-start gap-3 px-4 py-3">
            <span class="flex-1">
              <span class="block text-[13px] font-semibold text-ink">{{ o.label }}</span>
              <span class="mt-0.5 block text-[12px] leading-snug text-ink-muted">{{ o.hint }}</span>
            </span>
            <span class="mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border-[1.5px] transition-colors"
              [class]="on ? 'border-primary bg-primary' : 'border-line-strong'">
              @if (on) { <svg [lucideIcon]="icons.check" [size]="11" [strokeWidth]="3" class="text-white" /> }
            </span>
          </span>
        </label>
      }
    </div>
  `,
})
export class SoldOutSettingComponent {
  protected readonly icons = icons;
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(CatalogApi);
  private readonly toast = inject(ToastService);
  protected readonly canWrite = this.ctx.can('PRODUCTS_WRITE');

  protected readonly soldOutOptions: { id: SoldOutDisplay; label: string; hint: string; preview: ('ok' | 'sold' | 'gone')[] }[] = [
    { id: 'SHOW', label: 'Pokazuj normalnie', hint: 'Zostają na swoim miejscu, z etykietą „Wyprzedane”.', preview: ['ok', 'sold', 'ok', 'ok'] },
    { id: 'LAST', label: 'Na końcu listy', hint: 'Najpierw dostępne, wyprzedane przesuwają się na koniec.', preview: ['ok', 'ok', 'ok', 'sold'] },
    { id: 'HIDE', label: 'Ukryj', hint: 'Znikają z kategorii, wyszukiwarki i sekcji strony.', preview: ['ok', 'ok', 'ok', 'gone'] },
  ];
  protected readonly soldOut = signal<SoldOutDisplay>('SHOW');
  protected readonly savingDisplay = signal(false);
  private readonly display = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.catalogDisplay(params) });
  private readonly syncDisplay = effect(() => {
    const v = this.display.value();
    if (v) this.soldOut.set(v.soldOut);
  });

  protected async saveSoldOut(value: SoldOutDisplay): Promise<void> {
    const before = this.soldOut();
    this.soldOut.set(value);
    this.savingDisplay.set(true);
    try {
      await firstValueFrom(this.api.saveCatalogDisplay(this.ctx.tenantId(), value));
      this.toast.success('Zapisano ustawienie wyprzedanych produktów.');
    } catch (e) {
      this.soldOut.set(before);
      this.toast.error(e instanceof ApiError ? e.message : 'Nie udało się zapisać ustawienia.');
    } finally {
      this.savingDisplay.set(false);
    }
  }
}
