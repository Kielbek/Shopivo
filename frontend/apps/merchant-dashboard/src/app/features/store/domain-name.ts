/** Accept a hostname or a pasted storefront URL. Never submit the path, query or fragment. */
export function normalizeDomain(value: string): string | null {
  const raw = value.trim().replace(/^https?:\/\//i, '').split(/[/?#]/, 1)[0].replace(/\.$/, '');
  if (!raw || /[\s:@%\\]/.test(raw)) return null;
  try {
    const host = new URL('https://' + raw).hostname;
    if (host.length > 253 || !host.includes('.') || /^\d+(\.\d+){3}$/.test(host)) return null;
    return host.split('.').every(part => /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/.test(part)) ? host : null;
  } catch {
    return null;
  }
}
