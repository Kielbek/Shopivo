import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { LucideDynamicIcon } from '@lucide/angular';
import { IncomingInvitation } from '@shopivo/shared-models';
import { ButtonComponent, icons } from '@shopivo/shared-ui';
import { InvitationInbox, expiresIn, timeAgo } from './invitation-inbox';

/** One pending invitation with Join / Decline (decline asks once more). Used in the bell and on the store picker. */
@Component({
  selector: 'sv-invitation-card',
  imports: [LucideDynamicIcon, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex gap-3' },
  template: `
    <span class="flex size-9 shrink-0 items-center justify-center rounded-[10px] bg-primary-soft text-primary-strong" aria-hidden="true">
      <svg [lucideIcon]="icons.userPlus" [size]="17" />
    </span>
    <div class="min-w-0 flex-1">
      <p class="text-[13.5px] leading-snug text-ink">
        <strong class="font-semibold">{{ inv().invitedByName ?? 'Zespół sklepu' }}</strong> zaprasza Cię do zespołu sklepu
        <strong class="font-semibold">{{ inv().storeName }}</strong>
      </p>
      <p class="mt-1 text-[12px] text-ink-muted">
        Rola: <span class="text-ink-soft">{{ inv().roleLabel }}</span> · {{ ago() }} · {{ expires() }}
      </p>
      @if (confirming()) {
        <div class="mt-2.5 rounded-[10px] border border-line bg-page px-3 py-2.5">
          <p class="text-[12.5px] text-ink-soft">Odrzucić zaproszenie? Zniknie ono z listy oczekujących zaproszeń sklepu.</p>
          <div class="mt-2 flex gap-2">
            <button sv-button size="sm" variant="danger" [loading]="busy()" (click)="decline()">Odrzuć</button>
            <button sv-button size="sm" variant="ghost" [disabled]="busy()" (click)="confirming.set(false)">Anuluj</button>
          </div>
        </div>
      } @else {
        <div class="mt-2.5 flex gap-2">
          <button sv-button size="sm" [loading]="busy()" (click)="accept()">Dołącz do zespołu</button>
          <button sv-button size="sm" variant="ghost" [disabled]="busy()" (click)="confirming.set(true)">Odrzuć</button>
        </div>
      }
    </div>
  `,
})
export class InvitationCard {
  private readonly inbox = inject(InvitationInbox);
  protected readonly icons = icons;
  readonly inv = input.required<IncomingInvitation>();
  /** Emitted after the invitation was accepted or declined. */
  readonly done = output<void>();

  protected readonly confirming = signal(false);
  protected readonly busy = computed(() => this.inbox.busy() === this.inv().id);
  protected readonly ago = computed(() => timeAgo(this.inv().createdAt));
  protected readonly expires = computed(() => expiresIn(this.inv().expiresAt));

  protected async accept(): Promise<void> {
    if (await this.inbox.accept(this.inv())) this.done.emit();
  }

  protected async decline(): Promise<void> {
    if (await this.inbox.decline(this.inv())) this.done.emit();
  }
}
