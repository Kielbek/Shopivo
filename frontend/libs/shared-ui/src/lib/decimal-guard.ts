/**
 * App-wide rule for decimal fields (`inputmode="decimal"`): amounts take at most 2 digits after the comma, and an amount
 * typed without grosze is shown as "279,00" when the field is left. A field can opt out with `data-decimals="N"`:
 * it then takes at most N decimals (kilograms 3, centimetres 1, an exchange rate 4, a percentage 2) and is not padded.
 */
let installed = false;

function fieldOf(target: EventTarget | null): HTMLInputElement | null {
  return target instanceof HTMLInputElement && target.inputMode === 'decimal' && !target.readOnly ? target : null;
}

function limitOf(el: HTMLInputElement): number {
  const custom = el.dataset['decimals'];
  return custom !== undefined && custom !== '' ? Math.max(0, Number(custom)) : 2;
}

export function installDecimalGuard(doc: Document): void {
  if (installed) return;
  installed = true;

  doc.addEventListener('beforeinput', (event) => {
    const e = event as InputEvent;
    const el = fieldOf(e.target);
    if (!el || !e.inputType.startsWith('insert')) return;
    const data = e.data ?? e.dataTransfer?.getData('text/plain') ?? '';
    let start: number | null = null;
    let end: number | null = null;
    try { start = el.selectionStart; end = el.selectionEnd; } catch { /* type=number has no selection */ }
    const next = start === null || end === null ? el.value + data : el.value.slice(0, start) + data + el.value.slice(end);
    const fraction = next.replace(/\s/g, '').split(/[.,]/)[1];
    if (fraction !== undefined && fraction.length > limitOf(el)) e.preventDefault();
  }, true);

  doc.addEventListener('focusout', (event) => {
    const el = fieldOf(event.target);
    if (!el || el.type === 'number' || el.dataset['decimals'] !== undefined) return;
    const raw = el.value.replace(/[\s\u00a0]/g, '');
    if (!/^\d+([.,]\d{0,2})?$/.test(raw)) return; // empty or not a plain amount: leave it to validation
    const padded = Number(raw.replace(',', '.')).toFixed(2).replace('.', ',');
    if (padded === el.value) return;
    el.value = padded;
    el.dispatchEvent(new Event('input', { bubbles: true })); // models (ngModel, signals) see the new value
  }, true);
}
