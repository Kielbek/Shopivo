import { Component, computed, inject, input, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { ButtonComponent, ToastService, rxResource } from '@shopivo/shared-ui';
import { ApiError } from '@shopivo/api-client';
import { StoreContext } from '../store/store-context';

@Component({
  selector: 'sv-digital-file',
  imports: [ButtonComponent],
  template: ` <p class="mb-3 text-sm text-ink-soft">
      Po wpłacie klient otrzyma ten sam PDF dla każdego wariantu. Zmiana dotyczy przyszłych zamówień. Plik zapisuje się od razu.
    </p>
    @if (state.error()) {
      <p role="alert">Zapisz produkt jako cyfrowy i odśwież stronę.</p>
    } @else if (state.hasValue()) {
      <div class="flex flex-wrap items-center gap-3">
        <input #picker type="file" hidden accept="application/pdf" (change)="choose(picker)" />
        <span class="mr-auto text-sm">{{ state.value() ? 'PDF aktywny' : 'Brak pliku' }}</span>
        @if (state.value()) {
          <button sv-button type="button" variant="ghost" [disabled]="busy()" (click)="save(null)">Wyłącz</button>
        }
        <button sv-button type="button" variant="secondary" [loading]="busy()" (click)="picker.click()">
          {{ state.value() ? 'Zmień PDF' : 'Dodaj PDF' }} · do 5 MB
        </button>
      </div>
    }`,
})
export class DigitalFile {
  readonly id = input.required<string>();
  private ctx = inject(StoreContext);
  private http = inject(HttpClient);
  private toast = inject(ToastService);
  private url = computed(
    () =>
      '/api/v1/tenants/' +
      encodeURIComponent(this.ctx.tenantId()) +
      '/products/' +
      encodeURIComponent(this.id()) +
      '/delivery-pdf',
  );
  state = rxResource({ params: () => this.url(), stream: ({ params }) => this.http.get<boolean>(params) });
  busy = signal(false);
  choose(el: HTMLInputElement) {
    const file = el.files?.[0];
    el.value = '';
    if (file) void this.save(file);
  }
  async save(file: File | null) {
    if (file && (file.type !== 'application/pdf' || file.size > 5000000)) {
      this.toast.error('Wybierz PDF do 5 MB.');
      return;
    }
    if (!confirm(file ? 'Wysyłać ' + file.name + ' po opłaceniu nowych zamówień?' : 'Wyłączyć automatyczną wysyłkę PDF?')) return;
    this.busy.set(true);
    try {
      await firstValueFrom(
        file ? this.http.put(this.url(), file, { headers: { 'Content-Type': 'application/pdf' } }) : this.http.delete(this.url()),
      );
      this.state.set(!!file);
      this.toast.success('Zapisano ustawienia PDF.');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
