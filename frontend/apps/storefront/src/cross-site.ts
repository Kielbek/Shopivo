/**
 * Store pages call the storefront API on their own address, so a real visitor's browser marks those requests
 * `Sec-Fetch-Site: same-origin`. A state-changing request marked `same-site` or `cross-site` comes from another page —
 * notably another store on a sibling subdomain of the platform domain, which browsers treat as the same site and send
 * the customer's SameSite=Lax session cookie to. Those are refused. Requests without the header (older browsers,
 * servers) pass: the backend's own checks still apply.
 */
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
/** RFC 8058 one-click unsubscribe is posted by mail providers from elsewhere by design (no cookies involved). */
const OPEN_PATHS = ['/api/v1/storefront/newsletter/unsubscribe-one-click'];

export function refusedCrossSite(method: string, path: string, fetchSite: string | string[] | undefined): boolean {
  if (SAFE_METHODS.has(method.toUpperCase())) return false;
  if (OPEN_PATHS.some((p) => path === p || path.startsWith(p + '?'))) return false;
  const site = Array.isArray(fetchSite) ? fetchSite[0] : fetchSite;
  return site === 'same-site' || site === 'cross-site';
}
