import type { LucideIconData } from '@lucide/angular';

type Glyph = readonly (readonly [string, Readonly<Record<string, string | number>>])[];

// Hugeicons stroke-rounded glyphs are filled outlines. Do not stroke the edges again.
// Lucide's dynamic renderer accepts class, but does not bind fill-rule on a path.
export function roundedIcon(name: string, paths: Glyph): LucideIconData {
  return {
    name,
    node: paths.map(([, p]) => ['path', {
      key: p['key'], d: p['d'], fill: 'currentColor', stroke: 'none',
      class: p['fillRule'] === 'evenodd' ? 'sv-evenodd' : null,
    }]),
  };
}

export function outline(name: string, d: string): LucideIconData {
  return { name, node: [['path', { d, fill: 'none', stroke: 'currentColor' }]] };
}
