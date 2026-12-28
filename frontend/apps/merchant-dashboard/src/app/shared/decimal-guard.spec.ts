import { installDecimalGuard } from '@shopivo/shared-ui';

describe('installDecimalGuard (kwoty: 2 miejsca po przecinku)', () => {
  installDecimalGuard(document);
  const field = (attrs: Record<string, string> = {}) => {
    const el = document.createElement('input');
    el.inputMode = 'decimal';
    Object.entries(attrs).forEach(([k, v]) => el.setAttribute(k, v));
    document.body.appendChild(el);
    return el;
  };
  const type = (el: HTMLInputElement, data: string) => {
    el.focus();
    el.setSelectionRange(el.value.length, el.value.length);
    const ev = new InputEvent('beforeinput', { data, inputType: 'insertText', cancelable: true, bubbles: true });
    const ok = el.dispatchEvent(ev);
    if (ok) el.value += data;
  };

  it('stops a third digit after the comma', () => {
    const el = field();
    for (const c of '79,999') type(el, c);
    expect(el.value).toBe('79,99');
  });

  it('adds ,00 when the field is left without grosze', () => {
    const el = field();
    el.value = '279';
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(el.value).toBe('279,00');
    el.value = '12,5';
    el.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(el.value).toBe('12,50');
  });

  it('lets fields with their own precision through, unpadded', () => {
    const kg = field({ 'data-decimals': '3' });
    for (const c of '0,125') type(kg, c);
    expect(kg.value).toBe('0,125');
    kg.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    expect(kg.value).toBe('0,125');
  });
});
