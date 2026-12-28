import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { AnnouncementsApi, StoreNotice } from '@shopivo/api-client';
import { AnnouncementBarComponent, rxResource } from '@shopivo/shared-ui';
import { catchError, of } from 'rxjs';

/** Announcements from the Sklepoo team above every store page; each person closes a closable one for themselves. */
@Component({
  selector: 'sv-store-announcements',
  imports: [AnnouncementBarComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @for (n of visible(); track n.id) {
      <sv-announcement-bar class="mb-5 block" [notice]="n" [base]="'/sklep/' + tenantId()" (dismissed)="dismiss(n)" />
    }
  `,
})
export class StoreAnnouncements {
  private readonly api = inject(AnnouncementsApi);
  readonly tenantId = input.required<string>();

  // A failure here must not disturb the page: the bar is simply not shown.
  private readonly notices = rxResource({
    params: () => this.tenantId() || undefined,
    stream: ({ params }) => this.api.forStore(params).pipe(catchError(() => of([] as StoreNotice[]))),
  });
  private readonly hidden = signal<ReadonlySet<string>>(new Set());
  protected readonly visible = computed(() => (this.notices.value() ?? []).filter((n) => !this.hidden().has(n.id)));

  protected dismiss(n: StoreNotice): void {
    this.hidden.update((s) => new Set([...s, n.id]));
    this.api.dismiss(this.tenantId(), n.id).subscribe({ error: () => this.hidden.update((s) => new Set([...s].filter((id) => id !== n.id))) });
  }
}
