import { ChangeDetectionStrategy, Component, computed, effect, input, output, signal } from '@angular/core';
import { ButtonComponent, DialogComponent } from '@shopivo/shared-ui';

/** Size of the crop area on screen and of the square image sent to the server. */
const STAGE = 288;
const OUTPUT = 512;
const MAX_ZOOM = 4;

/**
 * "Dopasuj zdjęcie": the chosen photo under a round frame, moved by dragging (mouse, finger or arrow keys) and
 * enlarged with the slider; saving sends exactly the square seen in the frame. The image always covers the frame,
 * so there are never empty edges.
 */
@Component({
  selector: 'sv-avatar-cropper',
  imports: [DialogComponent, ButtonComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <sv-dialog heading="Dopasuj zdjęcie" [width]="420" [sheet]="true" [open]="!!file()" (closed)="cancelled.emit()">
      <p>Przesuń zdjęcie i ustaw powiększenie. W panelu będzie widoczne w kółku.</p>
      <div class="mt-4 flex justify-center">
        <div class="crop-stage" [style.width.px]="stage" [style.height.px]="stage" tabindex="0" role="application"
          aria-label="Kadr zdjęcia. Przeciągnij lub użyj strzałek, aby przesunąć."
          (pointerdown)="down($event)" (pointermove)="move($event)" (pointerup)="up($event)" (pointercancel)="up($event)"
          (wheel)="wheel($event)" (keydown)="key($event)">
          @if (url(); as u) {
            <img [src]="u" alt="" draggable="false" (load)="loaded($event)"
              [style.width.px]="drawn().w" [style.height.px]="drawn().h"
              [style.transform]="'translate(' + pos().x + 'px,' + pos().y + 'px)'" />
          }
          <span class="crop-ring" aria-hidden="true"></span>
        </div>
      </div>
      <label class="mt-5 flex items-center gap-3 text-[12.5px] text-ink-soft">
        <span class="shrink-0">Powiększenie</span>
        <input type="range" class="sv-range min-w-0 flex-1" min="1" [max]="maxZoom" step="0.01" [value]="zoom()"
          (input)="setZoom(+$any($event.target).value)" aria-label="Powiększenie" />
      </label>
      <ng-container dialog-actions>
        <button sv-button type="button" variant="secondary" [disabled]="saving()" (click)="cancelled.emit()">Anuluj</button>
        <button sv-button type="button" [loading]="saving()" [disabled]="!ready()" (click)="save()">Zapisz zdjęcie</button>
      </ng-container>
    </sv-dialog>
  `,
  styles: `
    .crop-stage { position: relative; overflow: hidden; border-radius: 14px; background: var(--color-canvas);
      cursor: grab; touch-action: none; user-select: none; outline: none; }
    .crop-stage:active { cursor: grabbing; }
    .crop-stage:focus-visible { box-shadow: 0 0 0 2px var(--color-card), 0 0 0 4px var(--color-primary); }
    .crop-stage img { position: absolute; left: 0; top: 0; max-width: none; pointer-events: none; }
    .crop-ring { position: absolute; inset: 0; border-radius: 9999px; pointer-events: none;
      box-shadow: 0 0 0 999px rgb(15 17 21 / 0.6), inset 0 0 0 1px rgb(255 255 255 / 0.7); }
    .sv-range { accent-color: var(--color-primary); }
  `,
})
export class AvatarCropperComponent {
  readonly file = input<File | null>(null);
  readonly saving = input(false);
  readonly cropped = output<File>();
  readonly cancelled = output<void>();

  protected readonly stage = STAGE;
  protected readonly maxZoom = MAX_ZOOM;
  protected readonly url = signal<string | null>(null);
  private readonly natural = signal<{ w: number; h: number } | null>(null);
  protected readonly zoom = signal(1);
  protected readonly pos = signal({ x: 0, y: 0 });
  protected readonly ready = computed(() => !!this.natural());
  private image: HTMLImageElement | null = null;
  private drag: { id: number; x: number; y: number; start: { x: number; y: number } } | null = null;

  /** Image size on screen: covers the frame at zoom 1. */
  protected readonly drawn = computed(() => {
    const n = this.natural();
    if (!n) return { w: 0, h: 0 };
    const base = Math.max(STAGE / n.w, STAGE / n.h) * this.zoom();
    return { w: n.w * base, h: n.h * base };
  });

  constructor() {
    effect((onCleanup) => {
      const f = this.file();
      this.natural.set(null);
      this.zoom.set(1);
      if (!f) return this.url.set(null);
      const u = URL.createObjectURL(f);
      this.url.set(u);
      onCleanup(() => URL.revokeObjectURL(u));
    });
  }

  protected loaded(e: Event): void {
    const img = e.target as HTMLImageElement;
    this.image = img;
    this.natural.set({ w: img.naturalWidth, h: img.naturalHeight });
    const d = this.drawn();
    this.pos.set({ x: (STAGE - d.w) / 2, y: (STAGE - d.h) / 2 });
  }

  private clamp(p: { x: number; y: number }): { x: number; y: number } {
    const d = this.drawn();
    return { x: Math.min(0, Math.max(STAGE - d.w, p.x)), y: Math.min(0, Math.max(STAGE - d.h, p.y)) };
  }

  /** Zooms around the centre of the frame, so what is in the middle stays there. */
  protected setZoom(z: number): void {
    const before = this.drawn();
    const p = this.pos();
    const cx = (STAGE / 2 - p.x) / (before.w || 1);
    const cy = (STAGE / 2 - p.y) / (before.h || 1);
    this.zoom.set(Math.min(MAX_ZOOM, Math.max(1, z)));
    const after = this.drawn();
    this.pos.set(this.clamp({ x: STAGE / 2 - cx * after.w, y: STAGE / 2 - cy * after.h }));
  }

  protected down(e: PointerEvent): void {
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    this.drag = { id: e.pointerId, x: e.clientX, y: e.clientY, start: this.pos() };
  }

  protected move(e: PointerEvent): void {
    if (!this.drag || this.drag.id !== e.pointerId) return;
    this.pos.set(this.clamp({ x: this.drag.start.x + e.clientX - this.drag.x, y: this.drag.start.y + e.clientY - this.drag.y }));
  }

  protected up(e: PointerEvent): void {
    if (this.drag?.id === e.pointerId) this.drag = null;
  }

  protected wheel(e: WheelEvent): void {
    e.preventDefault();
    this.setZoom(this.zoom() * (e.deltaY < 0 ? 1.08 : 1 / 1.08));
  }

  protected key(e: KeyboardEvent): void {
    const step = e.shiftKey ? 32 : 8;
    const moves: Record<string, [number, number]> = { ArrowLeft: [step, 0], ArrowRight: [-step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
    const m = moves[e.key];
    if (m) {
      e.preventDefault();
      const p = this.pos();
      this.pos.set(this.clamp({ x: p.x + m[0], y: p.y + m[1] }));
    } else if (e.key === '+' || e.key === '=') {
      this.setZoom(this.zoom() + 0.1);
    } else if (e.key === '-') {
      this.setZoom(this.zoom() - 0.1);
    }
  }

  protected save(): void {
    if (!this.image) return;
    const k = OUTPUT / STAGE;
    const canvas = document.createElement('canvas');
    canvas.width = OUTPUT;
    canvas.height = OUTPUT;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, OUTPUT, OUTPUT);
    ctx.imageSmoothingQuality = 'high';
    const d = this.drawn();
    const p = this.pos();
    ctx.drawImage(this.image, p.x * k, p.y * k, d.w * k, d.h * k);
    canvas.toBlob((blob) => {
      if (blob) this.cropped.emit(new File([blob], 'zdjecie-profilu.jpg', { type: 'image/jpeg' }));
    }, 'image/jpeg', 0.92);
  }
}
