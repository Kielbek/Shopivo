import { ArtStyle, Motif } from './occasions';
import { figureSvg } from './promo-figures';

/**
 * Promotional graphic of a promotion, drawn as SVG from its occasion's style: eyebrow (occasion), the discount in
 * large type ("−20%", or "do −30%" when products have different discounts), dates and the store's name. Used as the
 * promotion's picture in the panel and downloadable as PNG for social media and newsletters.
 */
export interface ArtInput {
  style: ArtStyle;
  /** "−20%", "−30 zł". */
  discount: string;
  /** Shown before the discount in smaller type ("do" when discounts differ). */
  prefix?: string;
  /** "24.11 – 1.12" */
  dates?: string;
  store?: string;
}

export type ArtFormat = 'wide' | 'square';
export const ART_SIZE: Record<ArtFormat, { w: number; h: number }> = { wide: { w: 1200, h: 628 }, square: { w: 1080, h: 1080 } };

const FONT = `'Inter','Helvetica Neue',Helvetica,Arial,sans-serif`;

function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** Deterministic pseudo-random numbers (the same promotion always gets the same picture). */
function rng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) h = Math.imul(h ^ seed.charCodeAt(i), 3432918353), h = (h << 13) | (h >>> 19);
  return () => {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

const r1 = (n: number) => Math.round(n * 10) / 10;

interface Box { x: number; y: number; w: number; h: number; }

/** Decoration, kept to the area beside or above the text. */
function motif(m: Motif, s: ArtStyle, W: number, H: number, box: Box, rand: () => number): string {
  const { accent, ink } = s;
  const a2 = s.accent2 ?? accent;
  const out: string[] = [];
  switch (m) {
    case 'stripes': {
      // A slanted accent panel with fine diagonal lines
      const x0 = box.x + box.w * 0.18, top = box.y, bottom = box.y + box.h;
      const poly = `${r1(x0 + box.w * 0.22)},${top} ${W},${top} ${W},${bottom} ${r1(x0)},${bottom}`;
      out.push(`<polygon points="${poly}" fill="${accent}"/>`);
      const lines: string[] = [];
      for (let x = -H; x < W; x += 26) lines.push(`M${x},${H} L${x + H},0`);
      out.push(`<clipPath id="sc"><polygon points="${poly}"/></clipPath>`,
        `<path d="${lines.join(' ')}" stroke="${s.bg}" stroke-opacity=".14" stroke-width="7" clip-path="url(#sc)"/>`);
      break;
    }
    case 'grid': {
      const g: string[] = [];
      const horizon = H * 0.42;
      for (let i = 0; i <= 16; i++) { const x = (W / 16) * i; g.push(`M${r1(W / 2 + (x - W / 2) * 0.15)},${r1(horizon)} L${r1(x * 1.6 - W * 0.3)},${H}`); }
      for (let i = 1; i <= 7; i++) { const y = horizon + (H - horizon) * Math.pow(i / 7, 1.8); g.push(`M0,${r1(y)} L${W},${r1(y)}`); }
      out.push(`<path d="${g.join(' ')}" stroke="${accent}" stroke-opacity=".28" stroke-width="2" fill="none"/>`);
      for (let i = 0; i < 14; i++) {
        const sz = 10 + rand() * 26;
        out.push(`<rect x="${r1(box.x + rand() * box.w)}" y="${r1(box.y + rand() * box.h * 0.9)}" width="${r1(sz)}" height="${r1(sz)}" fill="${rand() > 0.5 ? accent : a2}" opacity="${r1(0.35 + rand() * 0.5)}"/>`);
      }
      break;
    }
    case 'numerals':
      out.push(`<text x="${W - 30}" y="${r1(box.y + (W > H ? box.h * 0.36 : box.h * 0.62))}" text-anchor="end" font-family="${FONT}" font-weight="900" font-size="${r1(W > H ? box.h * 0.34 : box.h * 0.5)}" letter-spacing="-6" fill="none" stroke="${accent}" stroke-opacity=".6" stroke-width="3">11.11</text>`);
      break;
    case 'snow':
      for (let i = 0; i < 34; i++) {
        out.push(`<circle cx="${r1(box.x + rand() * box.w)}" cy="${r1(box.y + rand() * box.h)}" r="${r1(2 + rand() * 7)}" fill="${accent}" opacity="${r1(0.25 + rand() * 0.5)}"/>`);
      }
      for (let i = 0; i < 4; i++) {
        const cx = box.x + box.w * (0.2 + rand() * 0.7), cy = box.y + box.h * (0.1 + rand() * 0.75), r = 26 + rand() * 46;
        const arms: string[] = [];
        for (let k = 0; k < 6; k++) {
          const t = (Math.PI / 3) * k, ex = cx + Math.cos(t) * r, ey = cy + Math.sin(t) * r;
          arms.push(`M${r1(cx)},${r1(cy)} L${r1(ex)},${r1(ey)}`);
          const bx = cx + Math.cos(t) * r * 0.6, by = cy + Math.sin(t) * r * 0.6;
          for (const d of [-0.6, 0.6]) arms.push(`M${r1(bx)},${r1(by)} L${r1(bx + Math.cos(t + d) * r * 0.28)},${r1(by + Math.sin(t + d) * r * 0.28)}`);
        }
        out.push(`<path d="${arms.join(' ')}" stroke="${accent}" stroke-opacity=".7" stroke-width="3" stroke-linecap="round" fill="none"/>`);
      }
      break;
    case 'hearts':
      for (let i = 0; i < 9; i++) {
        const sz = 30 + rand() * 90, x = box.x + rand() * (box.w - sz), y = box.y + rand() * (box.h - sz), rot = -25 + rand() * 50;
        const filled = rand() > 0.45;
        out.push(`<path transform="translate(${r1(x)} ${r1(y)}) rotate(${r1(rot)} ${r1(sz / 2)} ${r1(sz / 2)}) scale(${r1(sz / 100)})" d="M50 88 C20 66 4 50 4 31 C4 16 16 6 29 6 C39 6 46 12 50 20 C54 12 61 6 71 6 C84 6 96 16 96 31 C96 50 80 66 50 88Z" ${filled ? `fill="${accent}" opacity=".85"` : `fill="none" stroke="${accent}" stroke-width="${r1(400 / sz)}"`}/>`);
      }
      break;
    case 'petals':
      for (const [fx, fy, fr] of [[0.62, 0.32, 0.36], [0.9, 0.8, 0.26], [0.35, 0.92, 0.16]] as const) {
        const cx = box.x + box.w * fx, cy = box.y + box.h * fy, r = box.h * fr;
        const petals: string[] = [];
        for (let k = 0; k < 6; k++) petals.push(`<ellipse cx="${r1(cx)}" cy="${r1(cy - r * 0.5)}" rx="${r1(r * 0.24)}" ry="${r1(r * 0.5)}" transform="rotate(${k * 60} ${r1(cx)} ${r1(cy)})"/>`);
        out.push(`<g fill="${accent}" opacity=".55">${petals.join('')}</g><circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * 0.16)}" fill="${ink}" opacity=".8"/>`);
      }
      break;
    case 'eggs':
      for (const [fx, fy, fr, rot] of [[0.45, 0.4, 0.3, -14], [0.82, 0.55, 0.36, 10], [0.6, 0.9, 0.2, -4]] as const) {
        const cx = box.x + box.w * fx, cy = box.y + box.h * fy, ry = box.h * fr, rx = ry * 0.76;
        const id = `e${Math.round(fx * 100)}`;
        out.push(`<g transform="rotate(${rot} ${r1(cx)} ${r1(cy)})"><clipPath id="${id}"><ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}"/></clipPath>`,
          `<ellipse cx="${r1(cx)}" cy="${r1(cy)}" rx="${r1(rx)}" ry="${r1(ry)}" fill="${fx > 0.7 ? a2 : accent}"/>`,
          `<g clip-path="url(#${id})" fill="none" stroke="#fff" stroke-opacity=".75" stroke-width="${r1(ry * 0.07)}">`,
          `<path d="M${r1(cx - rx)},${r1(cy - ry * 0.2)} q${r1(rx / 2)},${r1(-ry * 0.16)} ${r1(rx)},0 t${r1(rx)},0"/>`,
          `<path d="M${r1(cx - rx)},${r1(cy + ry * 0.25)} l${r1(rx / 3)},${r1(-ry * 0.12)} l${r1(rx / 3)},${r1(ry * 0.12)} l${r1(rx / 3)},${r1(-ry * 0.12)} l${r1(rx / 3)},${r1(ry * 0.12)} l${r1(rx / 3)},${r1(-ry * 0.12)} l${r1(rx / 3)},${r1(ry * 0.12)}"/></g></g>`);
      }
      break;
    case 'sun': {
      const cx = box.x + box.w * 0.62, cy = box.y + box.h * 0.36, r = Math.min(box.w, box.h) * 0.3;
      out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${accent}"/>`);
      for (const k of [1.35, 1.7, 2.05]) out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r * k)}" fill="none" stroke="${accent}" stroke-opacity="${r1(0.5 / k)}" stroke-width="3"/>`);
      const waves: string[] = [];
      for (let j = 0; j < 3; j++) {
        const y = H - 40 - j * 34;
        let d = `M${r1(box.x - 40)},${y}`;
        for (let x = box.x - 40; x < W + 60; x += 80) d += ` q20,-16 40,0 t40,0`;
        waves.push(d);
      }
      out.push(`<path d="${waves.join(' ')}" stroke="${ink}" stroke-opacity=".22" stroke-width="4" fill="none" stroke-linecap="round"/>`);
      break;
    }
    case 'lines': {
      const ls: string[] = [];
      for (let y = 64; y < H; y += 46) ls.push(`M0,${y} L${W},${y}`);
      out.push(`<path d="${ls.join(' ')}" stroke="#7aa7d6" stroke-opacity=".35" stroke-width="2"/>`,
        `<path d="M${r1(W - box.w * 0.08)},0 V${H}" stroke="${accent}" stroke-opacity=".6" stroke-width="3"/>`);
      for (const f of [0.22, 0.5, 0.78]) out.push(`<circle cx="${r1(W - box.w * 0.035)}" cy="${r1(H * f)}" r="14" fill="${ink}" opacity=".12"/>`);
      break;
    }
    case 'confetti': {
      const colors = [accent, a2, ink];
      for (let i = 0; i < 40; i++) {
        const x = box.x + rand() * box.w, y = box.y + rand() * box.h, c = colors[i % 3], o = r1(0.55 + rand() * 0.4), sz = 10 + rand() * 18;
        const k = i % 3;
        if (k === 0) out.push(`<circle cx="${r1(x)}" cy="${r1(y)}" r="${r1(sz / 2)}" fill="${c}" opacity="${o}"/>`);
        else if (k === 1) out.push(`<rect x="${r1(x)}" y="${r1(y)}" width="${r1(sz * 1.6)}" height="${r1(sz * 0.6)}" rx="3" fill="${c}" opacity="${o}" transform="rotate(${r1(rand() * 180)} ${r1(x)} ${r1(y)})"/>`);
        else out.push(`<path d="M${r1(x)},${r1(y)} l${r1(sz)},${r1(sz * 0.3)} l${r1(-sz * 0.7)},${r1(sz * 0.8)}z" fill="${c}" opacity="${o}"/>`);
      }
      break;
    }
    case 'moon': {
      const cx = box.x + box.w * 0.66, cy = box.y + box.h * 0.38, r = Math.min(box.w, box.h) * 0.3;
      out.push(`<mask id="mn"><rect width="${W}" height="${H}" fill="#fff"/><circle cx="${r1(cx + r * 0.42)}" cy="${r1(cy - r * 0.22)}" r="${r1(r * 0.86)}" fill="#000"/></mask>`,
        `<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(r)}" fill="${accent}" mask="url(#mn)"/>`);
      for (let i = 0; i < 26; i++) out.push(`<circle cx="${r1(box.x + rand() * box.w)}" cy="${r1(box.y + rand() * box.h)}" r="${r1(1.5 + rand() * 3.5)}" fill="${ink}" opacity="${r1(0.3 + rand() * 0.6)}"/>`);
      break;
    }
    case 'bolt': {
      const x = box.x + box.w * 0.3, y = box.y + box.h * 0.05, k = box.h / 600;
      out.push(`<path transform="translate(${r1(x)} ${r1(y)}) scale(${r1(k * 1.05)}) rotate(8)" d="M190 0 L40 330 H170 L110 600 L340 230 H200 L300 0Z" fill="${accent}"/>`,
        `<path transform="translate(${r1(x + 26)} ${r1(y + 18)}) scale(${r1(k * 1.05)}) rotate(8)" d="M190 0 L40 330 H170 L110 600 L340 230 H200 L300 0Z" fill="none" stroke="${accent}" stroke-opacity=".35" stroke-width="5"/>`);
      break;
    }
    case 'rings': {
      const cx = box.x + box.w * 0.9, cy = box.y + box.h * 0.1;
      for (let i = 1; i <= 7; i++) out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(box.h * 0.16 * i)}" fill="none" stroke="${accent}" stroke-opacity="${r1(0.42 - i * 0.04)}" stroke-width="${i === 1 ? 0 : 3}"/>`);
      out.push(`<circle cx="${r1(cx)}" cy="${r1(cy)}" r="${r1(box.h * 0.16)}" fill="${accent}" opacity=".9"/>`);
      break;
    }
  }
  return out.join('');
}

/** Motifs that are one big shape — with an illustration they would compete with it, so they are left out. */
const BOLD_MOTIFS: Motif[] = ['bolt', 'sun', 'rings', 'eggs', 'moon', 'petals', 'numerals'];

/** The pattern behind, then the occasion's illustration beside the discount (wide) or above it (square). */
function background(s: ArtStyle, W: number, H: number, box: Box, rand: () => number, wide: boolean): string {
  if (!s.figure) return motif(s.motif, s, W, H, box, rand);
  const parts: string[] = [];
  if (s.motif === 'stripes') parts.push(motif(s.motif, s, W, H, box, rand));
  else if (!BOLD_MOTIFS.includes(s.motif)) parts.push(`<g opacity=".45">${motif(s.motif, s, W, H, box, rand)}</g>`);
  const [cx, cy, size] = wide ? [W - 240, H / 2 + 4, 420] : [W - 300, 330, 330];
  if (s.motif !== 'stripes') parts.push(`<circle cx="${cx}" cy="${cy + size * 0.04}" r="${r1(size * 0.47)}" fill="${s.accent}" opacity=".12"/>`);
  parts.push(figureSvg(s.figure, s, cx, cy, size));
  return parts.join('');
}

/** The graphic as an SVG document. */
export function promoArt(input: ArtInput, format: ArtFormat = 'wide'): string {
  const { w: W, h: H } = ART_SIZE[format];
  const s = input.style;
  const rand = rng(s.label + format);
  const wide = format === 'wide';
  const pad = wide ? 72 : 90;
  // Decoration beside the text (wide) or above it (square)
  const box: Box = wide ? { x: W * 0.56, y: 0, w: W * 0.44, h: H } : { x: W * 0.4, y: 0, w: W * 0.6, h: H * 0.36 };
  // On the slanted panel (Black Week) the discount stays left of it
  const discountSize = wide ? (input.prefix ? 230 : 260) : (input.prefix ? 300 : 340);
  const eyebrowY = wide ? 112 : 150;
  const discountY = wide ? (input.prefix ? 455 : 430) : 760;
  const prefixY = discountY - discountSize * 0.78;
  const bottomY = H - (wide ? 62 : 90);
  const label = esc(s.label);
  const discount = esc(input.discount);
  const parts = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`,
    `<rect width="${W}" height="${H}" fill="${s.bg}"/>`,
    background(s, W, H, box, rand, wide),
    `<rect x="${pad}" y="${eyebrowY - 22}" width="44" height="6" fill="${s.accent}"/>`,
    `<text x="${pad + 62}" y="${eyebrowY - 10}" font-family="${FONT}" font-weight="800" font-size="${wide ? 26 : 32}" letter-spacing="${wide ? 5 : 6}" fill="${s.ink}">${label}</text>`,
  ];
  if (input.prefix) {
    parts.push(`<text x="${pad - 4}" y="${r1(prefixY)}" font-family="${FONT}" font-weight="700" font-size="${wide ? 58 : 76}" fill="${s.ink}" opacity=".9">${esc(input.prefix)}</text>`);
  }
  // Long amounts ("−150 zł") shrink to fit
  // …and stay clear of the illustration
  const maxWidth = wide ? W * (s.figure ? 0.58 : 0.62) - pad : W - pad * 2;
  const size = Math.min(discountSize, maxWidth / (input.discount.length * 0.72));
  parts.push(`<text x="${pad - size * 0.04}" y="${discountY}" font-family="${FONT}" font-weight="900" font-size="${r1(size)}" letter-spacing="${r1(-size * 0.045)}" fill="${s.ink}">${discount}</text>`);
  if (input.dates) parts.push(`<text x="${pad}" y="${bottomY}" font-family="${FONT}" font-weight="700" font-size="${wide ? 30 : 38}" fill="${s.ink}" opacity=".85">${esc(input.dates)}</text>`);
  if (input.store) {
    const onPanel = s.motif === 'stripes' && wide;
    parts.push(`<text x="${W - pad}" y="${bottomY}" text-anchor="end" font-family="${FONT}" font-weight="600" font-size="${wide ? 24 : 30}" fill="${onPanel ? s.bg : s.ink}" opacity=".8">${esc(input.store.slice(0, 40))}</text>`);
  }
  parts.push('</svg>');
  return parts.join('');
}

export function artDataUrl(input: ArtInput, format: ArtFormat = 'wide'): string {
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(promoArt(input, format));
}

/** Renders the graphic to PNG and downloads it (browser only). */
export async function downloadArt(input: ArtInput, format: ArtFormat, fileName: string): Promise<void> {
  const { w, h } = ART_SIZE[format];
  const img = new Image();
  img.decoding = 'async';
  img.src = artDataUrl(input, format);
  await img.decode();
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  canvas.getContext('2d')!.drawImage(img, 0, 0, w, h);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('PNG');
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
