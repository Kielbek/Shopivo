import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { SessionStore } from '@shopivo/api-client';
import { Me } from '@shopivo/shared-models';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ThemePreference } from './theme-preference';

describe('ThemePreference', () => {
  let systemDark = false;
  let listener: ((e: { matches: boolean }) => void) | null = null;

  beforeEach(() => {
    systemDark = false;
    listener = null;
    localStorage.clear();
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      get matches() { return systemDark; },
      addEventListener: (_: string, fn: (e: { matches: boolean }) => void) => { listener = fn; },
      removeEventListener: vi.fn(),
    })));
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideHttpClient(), provideHttpClientTesting()] });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('follows the system until a theme is chosen, and switches live with it', () => {
    systemDark = true;
    const theme = TestBed.inject(ThemePreference);
    expect(theme.choice()).toBe('system');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    listener?.({ matches: false });
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('remembers an explicit choice and forgets it when going back to system', () => {
    const theme = TestBed.inject(ThemePreference);
    theme.set('dark');
    expect(localStorage.getItem('sv-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    listener?.({ matches: false });
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    theme.set('system');
    expect(localStorage.getItem('sv-theme')).toBeNull();
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  it('reads the saved choice on start', () => {
    localStorage.setItem('sv-theme', 'light');
    systemDark = true;
    expect(TestBed.inject(ThemePreference).choice()).toBe('light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
  });

  const me = (panelTheme: Me['panelTheme']): Me => ({
    id: 'u', email: 'a@b.pl', firstName: 'A', lastName: 'B', locale: 'pl-PL', platformRole: null, mfaEnabled: false, mfaPending: false, panelTheme,
  });

  async function signIn(user: Me): Promise<HttpTestingController> {
    const http = TestBed.inject(HttpTestingController);
    const loading = TestBed.inject(SessionStore).refresh();
    http.expectOne('/api/v1/auth/me').flush(user);
    await loading;
    TestBed.tick();
    return http;
  }

  it('takes the theme saved on the account over the browser copy', async () => {
    localStorage.setItem('sv-theme', 'light');
    const theme = TestBed.inject(ThemePreference);
    const http = await signIn(me('DARK'));
    expect(theme.choice()).toBe('dark');
    expect(localStorage.getItem('sv-theme')).toBe('dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    http.expectNone('/api/v1/account/theme');
  });

  it('moves a browser choice onto an account that has none, once', async () => {
    localStorage.setItem('sv-theme', 'dark');
    TestBed.inject(ThemePreference);
    const http = await signIn(me(null));
    const req = http.expectOne('/api/v1/account/theme');
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual({ theme: 'DARK' });
  });

  it('saves a new choice on the account when signed in', async () => {
    const theme = TestBed.inject(ThemePreference);
    const http = await signIn(me('SYSTEM'));
    theme.set('light');
    expect(http.expectOne('/api/v1/account/theme').request.body).toEqual({ theme: 'LIGHT' });
  });
});
