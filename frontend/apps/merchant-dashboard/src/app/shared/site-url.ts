/**
 * Address of Sklepo's public website (home page, pricing, help, legal documents). The website is served by the
 * storefront SSR server, not by the panel: in production the panel runs on `panel.<domain>` and the website on
 * `<domain>`; locally (`ng serve` on :4200) the SSR server listens on :4000. Returns null where the website cannot be
 * told apart from the panel (the panel on its own domain without the `panel.` prefix), so callers never link or
 * redirect the panel to itself.
 */
export function siteOrigin(loc: Pick<Location, 'protocol' | 'hostname' | 'origin'> = location): string | null {
  const { protocol, hostname } = loc;
  if (hostname === 'localhost' || hostname === '127.0.0.1' || hostname.endsWith('.localhost')) return `${protocol}//localhost:4000`;
  if (hostname.startsWith('panel.')) return `${protocol}//${hostname.slice('panel.'.length)}`;
  return null;
}

/** A page of the website, e.g. `siteUrl('/regulamin')`; falls back to the path on the current origin. */
export function siteUrl(path = '/', loc?: Pick<Location, 'protocol' | 'hostname' | 'origin'>): string {
  return (siteOrigin(loc) ?? '') + path;
}
