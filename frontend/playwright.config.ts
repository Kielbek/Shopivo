import { defineConfig, devices } from '@playwright/test';

/**
 * End-to-end tests against a running local stack (see e2e/README.md): Postgres, Redis and Mailpit from docker compose,
 * the backend with the dev profile and the merchant panel dev server. Nothing here talks to real external services.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 150_000, // a registration may wait for the per-IP limit (see PanelApi.send)
  expect: { timeout: 15_000 },
  fullyParallel: false,
  retries: process.env['CI'] ? 1 : 0,
  reporter: process.env['CI'] ? 'github' : 'list',
  use: {
    baseURL: process.env['E2E_PANEL_URL'] ?? 'http://localhost:4200',
    locale: 'pl-PL',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [{
    name: 'chromium',
    use: {
      ...devices['Desktop Chrome'],
      // custom store domains in subscription-domain.spec.ts (*.test) point at the local store server
      launchOptions: { args: ['--host-resolver-rules=MAP *.test 127.0.0.1'] },
    },
  }],
  // local stand-in for Cloudflare for SaaS (custom domains); the backend is started pointing at it (e2e/README.md)
  webServer: {
    command: 'node e2e/support/fake-cloudflare.mjs',
    url: `http://127.0.0.1:${process.env['E2E_CLOUDFLARE_PORT'] ?? '8788'}/__e2e/health`,
    reuseExistingServer: true,
  },
});
