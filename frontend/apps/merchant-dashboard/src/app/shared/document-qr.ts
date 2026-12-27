import { toCanvas } from 'qrcode';

export async function addDocumentQr(doc: Document, kind: 'ORDER' | 'RETURN', id: string): Promise<void> {
  const code = doc.createElement('canvas');
  try {
    await toCanvas(code, 'SHOPIVO:' + kind + ':' + id, { width: 360, margin: 4 });
    code.setAttribute('aria-label', kind === 'ORDER' ? 'Kod QR zamówienia' : 'Kod QR zgłoszenia');
    code.style.cssText = 'float:right;width:30mm;height:30mm;break-inside:avoid';
    doc.body.prepend(code);
  } catch { /* The original printout is still usable without a QR code. */ }
}
