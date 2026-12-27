import { DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { ApiError, PushApi, PushDevice, PushSubscriptionJson } from '@shopivo/api-client';
import { ButtonComponent, DatePipe, ToastService, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { InstallPrompt } from '../../shared/install-prompt';

/** The id the server gave this browser's subscription, to tell "this device" apart in the list. */
const DEVICE_KEY = 'sv-push-device';

type Support = 'ok' | 'ios-install' | 'unsupported';

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const b64 = value.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((value.length + 3) % 4);
  const raw = atob(b64);
  const out = new Uint8Array(new ArrayBuffer(raw.length));
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

/**
 * Push notifications about new orders on this device (the panel as an app or a browser tab), the user's other
 * devices, and installing the panel as an app. Belongs to the account: one device gets notices from every store
 * where the user may see orders.
 */
@Component({
  selector: 'sv-push-card',
  imports: [ButtonComponent, DatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="sv-card px-5 py-4" aria-labelledby="push-heading">
      <div class="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
        <div class="min-w-0 max-w-md">
          <h2 id="push-heading" class="text-[15px] font-semibold text-ink">Powiadomienia o nowych zamówieniach</h2>
          <p class="mt-1 text-[13px] leading-5 text-ink-muted">{{ status() }}</p>
        </div>
        <div class="flex flex-wrap items-center gap-2">
          @switch (state()) {
            @case ('on') {
              <button sv-button variant="secondary" size="sm" [loading]="busy() === 'test'" [disabled]="!!busy()" (click)="sendTest(thisDevice()!)">Wyślij próbne</button>
              <button sv-button variant="ghost" size="sm" [loading]="busy() === 'off'" [disabled]="!!busy()" (click)="disable()">Wyłącz na tym urządzeniu</button>
            }
            @case ('off') {
              <button sv-button size="sm" [loading]="busy() === 'on'" [disabled]="!!busy()" (click)="enable()">Włącz na tym urządzeniu</button>
            }
          }
        </div>
      </div>

      @if (install.available()) {
        <div class="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <p class="max-w-md text-[13px] leading-5 text-ink-muted">Zainstaluj panel jako aplikację: otworzy się we własnym oknie, z ikoną na pulpicie lub ekranie telefonu.</p>
          <button sv-button variant="secondary" size="sm" (click)="installApp()">Zainstaluj aplikację</button>
        </div>
      }

      @if (devices.value()?.length) {
        <div class="mt-4 border-t border-line pt-3">
          <h3 class="text-[13px] font-semibold text-ink">Twoje urządzenia</h3>
          <ul class="mt-1">
            @for (d of devices.value(); track d.id) {
              <li class="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 py-2">
                <div class="min-w-0">
                  <p class="text-[13.5px] text-ink">{{ d.label }}@if (d.id === thisDevice()) {<span class="text-ink-muted"> · to urządzenie</span>}</p>
                  <p class="text-[12px] text-ink-muted">Włączone {{ d.createdAt | svDate: 'relative' }}@if (d.lastUsedAt) { · ostatnie powiadomienie {{ d.lastUsedAt | svDate: 'relative' }}}</p>
                </div>
                @if (d.id !== thisDevice()) {
                  <div class="flex items-center gap-1">
                    <button sv-button variant="ghost" size="sm" [disabled]="!!busy()" [attr.aria-label]="'Wyślij próbne na ' + d.label" (click)="sendTest(d.id)">Wyślij próbne</button>
                    <button sv-button variant="ghost" size="sm" [disabled]="!!busy()" [attr.aria-label]="'Usuń ' + d.label" (click)="remove(d)">Usuń</button>
                  </div>
                }
              </li>
            }
          </ul>
        </div>
      }
    </section>
  `,
})
export class PushCard {
  private readonly api = inject(PushApi);
  private readonly toast = inject(ToastService);
  private readonly win = inject(DOCUMENT).defaultView!;
  protected readonly install = inject(InstallPrompt);

  protected readonly config = rxResource({ stream: () => this.api.config() });
  protected readonly devices = rxResource({ stream: () => this.api.devices() });
  protected readonly busy = signal<'on' | 'off' | 'test' | null>(null);
  protected readonly permission = signal<NotificationPermission>('Notification' in this.win ? this.win.Notification.permission : 'denied');
  /** This browser's device id, when it still has a subscription the server knows. */
  private readonly storedId = signal<string | null>(this.read());
  private readonly hasSubscription = signal(false);
  protected readonly thisDevice = computed(() => {
    const id = this.storedId();
    return id && this.hasSubscription() && this.devices.value()?.some((d) => d.id === id) ? id : null;
  });

  private readonly support: Support = (() => {
    const nav = this.win.navigator;
    const ios = /iPhone|iPad|iPod/.test(nav.userAgent) || (nav.platform === 'MacIntel' && nav.maxTouchPoints > 1);
    const capable = 'serviceWorker' in nav && 'PushManager' in this.win && 'Notification' in this.win && this.win.isSecureContext;
    if (capable) return 'ok';
    return ios && !this.install.installed() ? 'ios-install' : 'unsupported';
  })();

  protected readonly state = computed<'loading' | 'disabled' | 'unsupported' | 'ios-install' | 'blocked' | 'on' | 'off'>(() => {
    const config = this.config.value();
    if (!config || this.devices.isLoading()) return 'loading';
    if (!config.enabled) return 'disabled';
    if (this.support !== 'ok') return this.support;
    if (this.thisDevice()) return 'on';
    return this.permission() === 'denied' ? 'blocked' : 'off';
  });

  protected readonly status = computed(() => {
    switch (this.state()) {
      case 'loading': return 'Wczytywanie…';
      case 'disabled': return 'Powiadomienia push nie są jeszcze uruchomione na serwerze Sklepoo. Nowe zamówienia zobaczysz w panelu i w e-mailach.';
      case 'ios-install': return 'Na iPhonie i iPadzie powiadomienia działają w aplikacji: w Safari stuknij Udostępnij → Do ekranu początkowego, otwórz panel z ikony i włącz je tutaj.';
      case 'unsupported': return 'Ta przeglądarka nie obsługuje powiadomień push. Użyj aktualnej wersji Chrome, Edge, Firefox lub Safari.';
      case 'blocked': return 'Powiadomienia dla panelu są zablokowane w ustawieniach przeglądarki. Odblokuj je przy pasku adresu (ikona kłódki), a potem wróć tutaj.';
      case 'on': return 'Włączone na tym urządzeniu. Każde zamówienie złożone przez klienta w Twoich sklepach pokaże się jako powiadomienie, także gdy panel jest zamknięty.';
      default: return 'Dostaniesz powiadomienie o każdym zamówieniu złożonym przez klienta w Twoich sklepach, także gdy panel jest zamknięty.';
    }
  });

  constructor() {
    void this.checkSubscription();
  }

  private async registration(): Promise<ServiceWorkerRegistration | null> {
    if (this.support !== 'ok') return null;
    return (await this.win.navigator.serviceWorker.getRegistration('/')) ?? null;
  }

  private async checkSubscription(): Promise<void> {
    const reg = await this.registration().catch(() => null);
    this.hasSubscription.set(!!(await reg?.pushManager.getSubscription().catch(() => null)));
  }

  protected async enable(): Promise<void> {
    const key = this.config.value()?.publicKey;
    if (!key) return;
    this.busy.set('on');
    try {
      const permission = await this.win.Notification.requestPermission();
      this.permission.set(permission);
      if (permission !== 'granted') return;
      const reg = await this.win.navigator.serviceWorker.register('/sw.js');
      await this.win.navigator.serviceWorker.ready;
      // A subscription made with another server key (or by another account) cannot be reused: start over.
      await (await reg.pushManager.getSubscription())?.unsubscribe();
      const subscription = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: base64UrlToBytes(key) });
      const { id } = await firstValueFrom(this.api.subscribe(subscription.toJSON() as PushSubscriptionJson));
      this.store(id);
      this.hasSubscription.set(true);
      this.devices.reload();
      this.toast.success('Powiadomienia włączone na tym urządzeniu');
    } catch (e) {
      this.toast.error(e instanceof DOMException
        ? 'Przeglądarka nie zgodziła się włączyć powiadomień. Spróbuj ponownie albo użyj innej przeglądarki.'
        : ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async disable(): Promise<void> {
    const id = this.thisDevice();
    this.busy.set('off');
    try {
      await (await (await this.registration())?.pushManager.getSubscription())?.unsubscribe();
      if (id) await firstValueFrom(this.api.remove(id)).catch((e) => { if (ApiError.from(e).status !== 404) throw e; });
      this.store(null);
      this.hasSubscription.set(false);
      this.devices.reload();
      this.toast.success('Powiadomienia wyłączone na tym urządzeniu');
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async sendTest(id: string): Promise<void> {
    this.busy.set('test');
    try {
      await firstValueFrom(this.api.sendTest(id));
      this.toast.success('Wysłaliśmy próbne powiadomienie. Powinno pojawić się za kilka sekund.');
      this.devices.reload();
    } catch (e) {
      const error = ApiError.from(e);
      this.toast.error(error.message);
      if (error.code === 'PUSH_EXPIRED') this.devices.reload();
    } finally {
      this.busy.set(null);
    }
  }

  protected async remove(device: PushDevice): Promise<void> {
    this.busy.set('off');
    try {
      await firstValueFrom(this.api.remove(device.id));
      this.toast.success(`Usunięto urządzenie ${device.label}`);
      this.devices.reload();
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(null);
    }
  }

  protected async installApp(): Promise<void> {
    if (await this.install.install()) this.toast.success('Panel zainstalowany jako aplikacja');
  }

  private read(): string | null {
    try {
      return this.win.localStorage.getItem(DEVICE_KEY);
    } catch {
      return null;
    }
  }

  private store(id: string | null): void {
    this.storedId.set(id);
    try {
      if (id) this.win.localStorage.setItem(DEVICE_KEY, id);
      else this.win.localStorage.removeItem(DEVICE_KEY);
    } catch {
      // Storage blocked: the device still works, it is just not marked as "this device" after a reload.
    }
  }
}
