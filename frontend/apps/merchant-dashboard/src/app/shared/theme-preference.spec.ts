import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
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
    TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection()] });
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
});
