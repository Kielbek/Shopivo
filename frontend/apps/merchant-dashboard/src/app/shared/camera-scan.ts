import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, input, output, signal, viewChild } from '@angular/core';
import { parseScan, ScanKind, ScanResult } from './scan-code';

@Component({
  selector: 'sv-camera-scan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display:inline-flex; flex:none }
    button { cursor:pointer; font:inherit; font-weight:550; min-height:44px }
    .trigger,.close { min-width:44px; display:inline-flex; align-items:center; justify-content:center; gap:7px; color:#204fa7; background:#edf3ff; border-radius:12px; font-size:13px }
    .trigger:has(span) { padding-inline:15px; border-radius:24px }
    .trigger:hover { background:#e2edff }
    dialog {
      position:fixed; inset:0; width:100%; height:100dvh; max-width:none; max-height:none;
      margin:0; padding:0; border:0; border-radius:0; overflow:auto; overscroll-behavior:contain;
      color:white; background:#0b1220; text-align:left; font:14px/1.45 'Inter Variable',sans-serif; white-space:normal;
    }
    dialog[open] { display:grid; grid-template-rows:auto minmax(100px,1fr) auto; isolation:isolate }
    dialog::backdrop { background:#0b1220 }
    video { position:absolute; inset:0; width:100%; height:100%; object-fit:cover; z-index:-1 }
    header, .body {
      padding-inline:max(20px,env(safe-area-inset-left)) max(20px,env(safe-area-inset-right));
      background:linear-gradient(to bottom,#050b16df,#07122655);
    }
    header { display:flex; align-items:center; justify-content:space-between; gap:12px; padding-block:calc(12px + env(safe-area-inset-top)) 12px }
    h2 { margin:0; font-size:18px; font-weight:620; letter-spacing:-.03em; overflow:hidden; text-overflow:ellipsis; white-space:nowrap }
    .close { background:#101a2b99; border:1px solid #ffffff50; border-radius:50%; color:white }
    .frame { display:grid; place-items:center; overflow:hidden; pointer-events:none; container-type:size }
    .guide {
      position:relative; width:min(82cqw,500px,165cqh); aspect-ratio:1.75;
      border:1px solid #ffffff70; border-radius:20px; box-shadow:0 0 0 100vmax #07122655;
    }
    .guide::before {
      content:''; position:absolute; inset:-2px; border:4px solid white; border-radius:inherit;
      mask:linear-gradient(to right,black 30px,transparent 30px calc(100% - 30px),black 0),
        linear-gradient(black 30px,transparent 30px calc(100% - 30px),black 0); mask-composite:intersect;
    }
    .beam {
      position:absolute; inset:6% 4%; background:linear-gradient(90deg,transparent,#80ebff 12% 88%,transparent) center/100% 3px no-repeat;
      filter:drop-shadow(0 0 5px #009aff);
    }
    @media(prefers-reduced-motion:no-preference) {
      .beam { animation:sweep 1.65s ease-in-out infinite alternate }
    }
    @keyframes sweep { from { transform:translateY(-48%) } to { transform:translateY(48%) } }
    .body { background:linear-gradient(#07122655,#050b16ec 48%); padding-block:18px calc(22px + env(safe-area-inset-bottom)); text-align:center }
    p { margin:0 auto; max-width:440px; text-shadow:0 1px 5px #000; overflow-wrap:anywhere }
    .retry { color:#a5dbff; display:block; margin:4px auto }
    .manual { display:flex; gap:8px; align-items:center; max-width:440px; margin:auto }
    label { display:block; margin:16px 0 7px; font-size:13px; font-weight:550 }
    .manual input { min-width:0; flex:1; height:46px; padding:0 12px; border:1px solid #ffffff70; border-radius:12px; font-size:16px; background:#111827ad; color:white }
    .manual input::placeholder { color:#d5dce8 }
    .manual button { padding:0 20px; border-radius:24px; background:white; color:#111827 }
    .issue { color:#ffbcb4; margin-top:6px }
    @media(max-height:480px) {
      header { padding-block:4px }
      .body { padding-block:6px max(6px,env(safe-area-inset-bottom)) }
      label { display:none }
      .manual { margin-top:6px }
    }
  `,
  template: `
    <button class="trigger" type="button" aria-haspopup="dialog" [attr.aria-label]="title()" [title]="title()" (click)="open()">
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true">
        <path d="M3 8V6a3 3 0 0 1 3-3h2m8 0h2a3 3 0 0 1 3 3v2M3 16v2a3 3 0 0 0 3 3h2m8 0h2a3 3 0 0 0 3-3v-2M7 9v6m4-7v8m3-7v6m3-7v8"/>
      </svg>
      @if (label()) { <span>{{ label() }}</span> }
    </button>
    <dialog #panel aria-label="Skaner kodów" (close)="stop()" (cancel)="stop()" (keydown)="$event.stopPropagation()">
      <header><h2>{{ title() }}</h2>
        <button type="button" class="close" aria-label="Zamknij skaner" autofocus (click)="close()">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-linecap="round" stroke-width="1.8"><path d="M6 6l12 12M18 6 6 18"/></svg>
        </button>
      </header>
      <video #video muted playsinline aria-label="Podgląd aparatu" [hidden]="!!error()"></video>
      <div class="frame" aria-hidden="true">
        @if (ready()) { <div class="guide"><span class="beam"></span></div> }
      </div>
      <div class="body">
        @if (error()) {
          <p role="status" class="error">{{ error() }}<button type="button" class="retry" (click)="start()">Spróbuj ponownie</button></p>
        } @else {
          <p role="status">{{ ready() ? hint() : 'Uruchamiam aparat…' }}</p>
        }
        <label>Lub wpisz kod ręcznie</label>
        <div class="manual">
          <input #manual autocomplete="off" maxlength="128" aria-label="Kod ręczny" [placeholder]="placeholder()"
            [attr.inputmode]="kind() === 'ean' ? 'numeric' : 'text'" (keydown.enter)="$event.preventDefault(); accept(manual.value)" />
          <button type="button" (click)="accept(manual.value)">Użyj</button>
        </div>
        @if (issue()) { <p class="issue" role="alert">{{ issue() }}</p> }
      </div>
    </dialog>
  `,
})
export class CameraScan implements OnDestroy {
  readonly title = input('Skanuj produkt');
  readonly kind = input<ScanKind>('product');
  readonly label = input('');
  readonly scanned = output<ScanResult>();
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private readonly video = viewChild.required<ElementRef<HTMLVideoElement>>('video');
  private readonly manual = viewChild.required<ElementRef<HTMLInputElement>>('manual');
  protected readonly error = signal('');
  protected readonly issue = signal('');
  protected readonly ready = signal(false);
  private stream?: MediaStream;
  private timer?: ReturnType<typeof setTimeout>;
  private session = 0;

  protected placeholder() {
    return { loyalty: 'Numer karty klienta', product: 'EAN lub SKU', ean: 'EAN lub GTIN', order: 'Numer zamówienia', return: 'Numer zgłoszenia' }[this.kind()];
  }
  protected hint() {
    return {
      loyalty: 'Pokaż kod QR z zakładki Punkty na koncie klienta lub wpisz numer karty.',
      product: 'Ustaw kod kreskowy lub QR z EAN albo SKU na środku kadru.',
      ean: 'Pokaż kod produktu z opakowania. Sprawdź odczyt przed zapisaniem.',
      order: 'Pokaż QR z wydruku lub kod z numerem zamówienia.',
      return: 'Pokaż QR z karty zwrotu lub reklamacji. Ręcznie możesz wpisać numer z bieżącej listy.',
    }[this.kind()];
  }

  protected open() {
    this.manual().nativeElement.value = '';
    this.panel().nativeElement.showModal();
    void this.start();
  }

  protected async start() {
    this.stop();
    this.error.set('');
    this.issue.set('');
    if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) {
      this.error.set('Aparat wymaga bezpiecznego połączenia HTTPS i obsługiwanej przeglądarki.');
      return;
    }
    const token = this.session;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: false, video: {
        facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 },
      } });
      if (token !== this.session) { stream.getTracks().forEach(t => t.stop()); return; }
      this.stream = stream;
      const video = this.video().nativeElement;
      video.muted = true;
      video.srcObject = stream;
      const [, decoder] = await Promise.all([video.play(), import('./scan-decoder')]);
      if (token !== this.session) return;
      const decode = decoder.createDecoder();
      this.ready.set(true);
      const read = () => {
        if (token !== this.session) return;
        if (!stream.active) { this.stop(); this.error.set('Aparat został wyłączony.'); return; }
        try {
          const value = decode(video);
          if (value) this.accept(value);
        } catch { this.stop(); this.error.set('Nie udało się odczytać obrazu.'); }
        if (token === this.session) this.timer = setTimeout(read, 200);
      };
      read();
    } catch (e) {
      if (token !== this.session) return;
      this.stop();
      this.error.set(e instanceof DOMException && e.name === 'NotAllowedError'
        ? 'Brak dostępu do aparatu. Zezwól na dostęp w ustawieniach przeglądarki lub wpisz kod.'
        : 'Nie udało się włączyć skanera. Sprawdź, czy aparat jest dostępny.');
    }
  }

  protected accept(text: string) {
    const result = parseScan(text, this.kind());
    if (!result) { this.issue.set('Nie pasuje do tego pola. Oczekiwany kod: ' + this.placeholder() + '.'); return; }
    this.close();
    this.scanned.emit(result);
  }

  @HostListener('document:visibilitychange')
  protected visibility() { if (document.hidden && this.panel().nativeElement.open) this.close(); }
  @HostListener('window:pagehide')
  protected close() {
    this.stop();
    this.panel().nativeElement.close();
  }

  protected stop() {
    this.session++;
    clearTimeout(this.timer);
    this.stream?.getTracks().forEach(track => track.stop());
    this.stream = undefined;
    this.ready.set(false);
  }
  ngOnDestroy() { this.stop(); }
}
