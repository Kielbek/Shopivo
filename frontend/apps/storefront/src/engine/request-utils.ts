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

export const MAX_PAGE = 500;

/** Only positive, safe integer page numbers are accepted; never send a fraction to Spring's int parameter. */
export function pageNumber(value: unknown): number {
  if (typeof value !== 'string' || !/^\d+$/.test(value)) return 1;
  const n = Number(value);
  return Number.isSafeInteger(n) && n > 0 ? Math.min(n, MAX_PAGE) : 1;
}

/** At most five clickable pages, all reachable through pageNumber. */
export function catalogPages(page: number, total: number, urlFor: (n: number) => string) {
  const count = Math.min(MAX_PAGE, total);
  const first = Math.max(1, Math.min(page - 2, count - 4));
  return Array.from({ length: Math.min(5, count) }, (_, i) => {
    const number = first + i;
    return { number, url: urlFor(number), current: number === page };
  });
}
