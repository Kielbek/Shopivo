import { ChangeDetectionStrategy, Component, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { AdminModerationApi, ApiError, ModerationDecision, ModerationSignal, SessionStore, StoreModeration } from '@shopivo/api-client';
import { ButtonComponent, CardComponent, DatePipe, DialogComponent, LoadingComponent, ToastService, formatDate, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { MODERATION_KIND, signalText } from './moderation-labels';

/** Moderation on a store's card: what to check, a decision, internal notes and the history. Never shown to the store. */
@Component({
  selector: 'sv-admin-store-moderation',
  imports: [FormsModule, ButtonComponent, CardComponent, DatePipe, DialogComponent, LoadingComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-card heading="Moderacja" [subheading]="subheading()">
      @if (data.value(); as m) {
        @if (m.signals.signals.length) {
          <ul class="grid gap-1.5">
            @for (code of m.signals.signals; track code) {
              @let t = text(code, m);
              <li class="flex min-w-0 gap-2"><span class="mt-[8px] size-1.5 shrink-0 rounded-full bg-warning-ink"></span>
                <span class="min-w-0"><span class="font-medium text-ink">{{ t.label }}</span><span class="ml-1 text-ink-muted">· {{ t.detail }}</span></span></li>
            }
          </ul>
        } @else {
          <p class="text-ink-muted">Nic nie wymaga sprawdzenia.</p>
        }

        @if (isAdmin && m.signals.tenantStatus === 'ACTIVE') {
          <div class="mt-4 flex flex-wrap gap-2">
            <button sv-button variant="secondary" size="sm" type="button" (click)="openDecision('OK')">Sprawdzony, bez uwag</button>
            <button sv-button variant="secondary" size="sm" type="button" (click)="openDecision('WARNING')">Wyślij ostrzeżenie</button>
          </div>
        }

        <div class="mt-5 border-t border-line pt-4">
          <label for="mod-note" class="sv-label">Notatka wewnętrzna</label>
          <textarea id="mod-note" class="sv-input mt-1.5" rows="2" maxlength="2000" placeholder="Widzi ją tylko zespół platformy."
            [(ngModel)]="note"></textarea>
          <div class="mt-2 flex justify-end">
            <button sv-button variant="secondary" size="sm" type="button" [disabled]="!note.trim()" [loading]="busy()" (click)="addNote()">Dodaj notatkę</button>
          </div>
        </div>

        @if (m.events.length) {
          <ol class="mt-2 grid gap-3.5">
            @for (e of m.events; track e.id) {
              <li class="min-w-0 border-l-2 pl-3" [class]="e.kind === 'NOTE' ? 'border-line-strong' : e.kind === 'OK' ? 'border-success' : 'border-danger'">
                <p class="text-[13px]"><span class="font-medium text-ink">{{ kind[e.kind] }}</span>
                  <span class="text-ink-muted"> · {{ e.createdAt | svDate }}@if (e.createdByName) { · {{ e.createdByName }}}</span></p>
                @if (e.body) {<p class="mt-0.5 whitespace-pre-line break-words text-ink-soft">{{ e.body }}</p>}
              </li>
            }
          </ol>
        }
      } @else if (data.isLoading()) {
        <sv-loading [rows]="3" />
      } @else {
        <p class="text-ink-muted">Nie udało się wczytać moderacji.</p>
      }
    </sv-card>

    <sv-dialog [heading]="decision() === 'WARNING' ? 'Wysłać ostrzeżenie?' : 'Oznaczyć jako sprawdzony?'" [open]="!!decision()" (closed)="decision.set(null)">
      @if (decision() === 'WARNING') {
        <p>Treść trafi e-mailem do właścicieli sklepu „{{ storeName() }}”. Napisz konkretnie, co mają poprawić.</p>
        <label for="mod-warning" class="sv-label mt-4">Wiadomość</label>
        <textarea id="mod-warning" class="sv-input mt-1.5" rows="5" maxlength="2000" [(ngModel)]="body"></textarea>
        <p class="mt-1.5 text-[12.5px] text-ink-muted">{{ body.trim().length }} / 2000 znaków. Sklep zniknie z kolejki moderacji na 30 dni.</p>
      } @else {
        <p>Sklep zniknie z kolejki moderacji na 30 dni. Sprzedawca nie dostaje żadnej wiadomości.</p>
        <label for="mod-ok" class="sv-label mt-4">Komentarz <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
        <textarea id="mod-ok" class="sv-input mt-1.5" rows="3" maxlength="2000" [(ngModel)]="body"></textarea>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="decision.set(null)">Anuluj</button>
        <button sv-button type="button" [disabled]="decision() === 'WARNING' && body.trim().length < 20" [loading]="busy()" (click)="decide()">
          {{ decision() === 'WARNING' ? 'Wyślij ostrzeżenie' : 'Zapisz' }}</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class StoreModerationCard {
  readonly tenantId = input.required<string>();
  readonly storeName = input('');
  readonly changed = output<void>();
  private readonly api = inject(AdminModerationApi);
  private readonly toast = inject(ToastService);
  protected readonly isAdmin = inject(SessionStore).isPlatformAdmin();
  protected readonly kind = MODERATION_KIND;
  protected readonly busy = signal(false);
  protected readonly decision = signal<ModerationDecision | null>(null);
  protected note = '';
  protected body = '';

  protected readonly data = rxResource({ params: () => this.tenantId(), stream: ({ params }) => this.api.store(params) });

  reload(): void {
    this.data.reload();
  }

  protected subheading(): string {
    const last = this.data.value()?.signals.lastDecision;
    return last ? `${this.kind[last.kind]}, ${formatDate(last.at, 'date')}` : 'Jeszcze nie sprawdzany';
  }

  protected text(code: ModerationSignal, m: StoreModeration) {
    return signalText(code, m.signals, m.thresholds);
  }

  protected openDecision(kind: ModerationDecision): void {
    this.body = '';
    this.decision.set(kind);
  }

  protected async addNote(): Promise<void> {
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.note(this.tenantId(), this.note.trim()));
      this.note = '';
      this.data.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }

  protected async decide(): Promise<void> {
    const kind = this.decision();
    if (!kind) return;
    this.busy.set(true);
    try {
      await firstValueFrom(this.api.decide(this.tenantId(), kind, this.body.trim() || null));
      this.toast.success(kind === 'WARNING' ? 'Ostrzeżenie wysłane do właścicieli sklepu.' : 'Zapisano: sklep sprawdzony.');
      this.decision.set(null);
      this.data.reload();
      this.changed.emit();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
