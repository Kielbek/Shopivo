import { escapeHtml } from './renderer';

/**
 * The store's own browser icon (Ustawienia → Ogólne → Ikona sklepu) as <link> tags: PNG first, SVG last — browsers
 * that read SVG icons take it, the others and the iPhone home screen use the PNG. Empty when the store has no icon.
 */
export function faviconLinks(favicon: Record<string, string> | null | undefined): string {
  if (!favicon) return '';
  const png = favicon['w400'];
  const svg = favicon['svg'];
  return (png ? `<link rel="icon" type="image/png" sizes="400x400" href="${escapeHtml(png)}"><link rel="apple-touch-icon" href="${escapeHtml(png)}">` : '')
    + (svg?.startsWith('data:image/svg+xml;base64,') ? `<link rel="icon" type="image/svg+xml" sizes="any" href="${escapeHtml(svg)}">` : '');
}
