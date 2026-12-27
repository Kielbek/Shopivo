import { ChangeDetectionStrategy, Component, ElementRef, HostListener, OnDestroy, input, output, signal, viewChild } from '@angular/core';
import { parseScan, ScanKind, ScanResult } from './scan-code';

@Component({
  selector: 'sv-camera-scan',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styles: `
    :host { display:inline-flex; flex:none }
    button { cursor:pointer; font:inherit; font-weight:550; min-height:44px }
    .trigger,.close { min-width:44px; display:inline-flex; align-items:center; justify-content:center; gap:7px; color:#204fa7; background:#edf3ff; border-radius:14px; font-size:13px }
    .trigger:has(span) { padding-inline:15px; border-radius:24px }
    .trigger:hover { background:#e2edff }
    dialog { box-sizing:border-box; width:min(440px,100%); max-width:none; max-height:94dvh; margin:auto; padding:0; border:0; background:white; color:#17191e; border-radius:22px; overscroll-behavior:contain; text-align:left; font:14px/1.45 'Inter Variable',sans-serif; white-space:normal }
    dialog::backdrop { background:#080f1c99; backdrop-filter:blur(3px) }
    header { display:flex; align-items:center; justify-content:space-between; padding:13px 15px 13px 20px; border-bottom:1px solid #e8eaf0 }
    h2 { font-size:18px; font-weight:620; letter-spacing:-.03em }
    .close { background:#f4f5f7; border-radius:50%; color:#20242a }
    .body { padding:18px 20px calc(22px + env(safe-area-inset-bottom)) }
    .frame { position:relative; overflow:hidden; background:#13171c; border-radius:16px; height:clamp(170px,35dvh,310px) }
    video { width:100%; height:100%; object-fit:cover }
    .guide { position:absolute; inset:12% 9%; border:2px solid #fff; border-radius:15px; box-shadow:0 0 0 200px #0f172a55; pointer-events:none }
    .guide:after { content:''; position:absolute; top:50%; inset-inline:5%; height:2px; background:#70baff; box-shadow:0 0 7px #3e94ff }
    p { margin:12px 0 0; color:#555c68; overflow-wrap:anywhere }
    .error { margin:0; padding:14px; border-radius:14px; background:#f2f5fa }
    .retry { color:#2357b3; display:block; margin-top:4px }
    .manual { display:flex; gap:8px; align-items:center }
    label { display:block; margin:18px 0 7px; font-size:13px; font-weight:550 }
    .manual input { min-width:0; flex:1; height:46px; padding:0 12px; border:1px solid #ced3dc; border-radius:12px; font-size:16px }
    .manual button { padding:0 17px; border-radius:24px; background:#111315; color:white }
    .issue { color:#ac3629 }
    @media(max-width:600px){ dialog { margin:auto 0 0; border-radius:22px 22px 0 0 } }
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
      <div class="body">
        <div class="frame" [hidden]="!!error()">
          <video #video muted playsinline aria-label="Podgląd aparatu"></video><div class="guide"></div>
        </div>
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
    return { product: 'EAN lub SKU', ean: 'EAN lub GTIN', order: 'Numer zamówienia', return: 'Numer zgłoszenia' }[this.kind()];
  }
  protected hint() {
    return {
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
