/** Decode an untrusted URL or cookie value. Malformed percent escapes are invalid input, not a server error. */
export function safeDecode(value: string): string | null {
  try {
    return decodeURIComponent(value);
  } catch {
    return null;
  }
}

/** Signed preview tokens are dot-separated, unlike opaque customer session tokens. */
export const validPreviewToken = (value: string | null): value is string =>
  value !== null && /^[A-Za-z0-9._-]{10,200}$/.test(value);

export function readCookie(header: string | undefined, name: string): string | null {
  for (const part of (header ?? '').split(';')) {
    const [key, ...rest] = part.trim().split('=');
    if (key === name) return safeDecode(rest.join('='));
  }
  return null;
}

/** Only positive, safe integer page numbers are accepted; never send a fraction to Spring's int parameter. */
export function pageNumber(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return 1;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, 500) : 1;
}
