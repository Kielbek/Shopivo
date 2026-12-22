// Local stand-in for Cloudflare for SaaS (custom hostnames) used by the E2E tests, like FakeCloudflare in the backend's
// integration tests. Start the backend with:
//   --shopivo.domains.cloudflare.api-url=http://127.0.0.1:8788/client/v4
//   CLOUDFLARE_API_TOKEN=e2e-cloudflare-token CLOUDFLARE_ZONE_ID=e2e-zone SHOPIVO_DOMAINS_CNAME_TARGET=sklepy.shopivo.localhost
// A test turns a hostname active (DNS and certificate ready) with POST /__e2e/activate?hostname=… .
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';

const PORT = Number(process.env.E2E_CLOUDFLARE_PORT ?? 8788);
const TOKEN = 'e2e-cloudflare-token';
const PREFIX = '/client/v4/zones/e2e-zone/custom_hostnames';
const hostnames = new Map();

const envelope = (success, result, code, message) => ({
  success, errors: success ? [] : [{ code, message }], messages: [], result: result ?? null,
});

function send(res, status, body) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify(body));
}

function body(req) {
  return new Promise((resolve) => {
    let data = '';
    req.on('data', (c) => (data += c));
    req.on('end', () => { try { resolve(JSON.parse(data || '{}')); } catch { resolve({}); } });
  });
}

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://127.0.0.1');
  if (url.pathname === '/__e2e/activate' && req.method === 'POST') {
    const h = [...hostnames.values()].find((x) => x.hostname === url.searchParams.get('hostname'));
    if (!h) return send(res, 404, { error: 'unknown hostname' });
    h.status = 'active';
    h.ssl.status = 'active';
    delete h.ownership_verification;
    h.verification_errors = [];
    return send(res, 200, h);
  }
  if (url.pathname === '/__e2e/health') return send(res, 200, { ok: true });
  if (req.headers.authorization !== `Bearer ${TOKEN}`) return send(res, 403, envelope(false, null, 10000, 'Authentication error'));
  if (!url.pathname.startsWith(PREFIX)) return send(res, 404, envelope(false, null, 7003, `Could not route to ${url.pathname}`));
  const id = url.pathname.length > PREFIX.length + 1 ? url.pathname.slice(PREFIX.length + 1) : null;
  if (req.method === 'POST') {
    const b = await body(req);
    if ([...hostnames.values()].some((x) => x.hostname === b.hostname)) {
      return send(res, 409, envelope(false, null, 1406, 'Duplicate custom hostname found.'));
    }
    const h = {
      id: randomUUID(), hostname: b.hostname, status: 'pending', created_at: new Date().toISOString(),
      ssl: { id: randomUUID(), type: 'dv', method: b.ssl?.method ?? 'http', status: 'initializing' },
      ownership_verification: { type: 'txt', name: `_cf-custom-hostname.${b.hostname}`, value: randomUUID() },
      verification_errors: ['custom hostname does not CNAME to this zone.'],
    };
    hostnames.set(h.id, h);
    return send(res, 201, envelope(true, h));
  }
  if (req.method === 'GET') {
    const h = id && hostnames.get(id);
    return h ? send(res, 200, envelope(true, h)) : send(res, 404, envelope(false, null, 1436, 'The custom hostname was not found.'));
  }
  if (req.method === 'DELETE') {
    return id && hostnames.delete(id)
      ? send(res, 200, envelope(true, { id }))
      : send(res, 404, envelope(false, null, 1436, 'The custom hostname was not found.'));
  }
  send(res, 405, envelope(false, null, 10000, 'Method not allowed'));
}).listen(PORT, '127.0.0.1', () => console.log(`fake Cloudflare on :${PORT}`));
