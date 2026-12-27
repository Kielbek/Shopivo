export type ScanKind = 'loyalty' | 'product' | 'ean' | 'order' | 'return';
export interface ScanResult { value: string; document: boolean }

export function parseScan(text: string, kind: ScanKind): ScanResult | null {
  const value = text.trim();
  if (!value || value.length > 128 || /[\u0000-\u001f\u007f]/.test(value)) return null;
  if (kind === 'loyalty') {
    const card = value.toUpperCase().replace(/^SKLEPOO:CARD:/, '').replace(/ /g, '');
    return /^[A-F0-9]{16}$/.test(card) ? { value: card, document: false } : null;
  }
  const ref = /^SHOPIVO:(ORDER|RETURN):([a-z0-9][a-z0-9_-]{0,79})$/i.exec(value);
  if (ref) return ref[1].toLowerCase() === kind ? { value: ref[2], document: true } : null;
  if (/^(?:shopivo:|[a-z][a-z0-9+.-]*:|\/\/)/i.test(value)) return null;
  if (kind === 'ean' && !/^(?:\d{8}|\d{12,14})$/.test(value)) return null;
  if (kind === 'order' || kind === 'return') {
    if (!/^#?\d{1,18}$/.test(value)) return null;
    return { value: value.replace(/^#/, ''), document: false };
  }
  return { value, document: false };
}
