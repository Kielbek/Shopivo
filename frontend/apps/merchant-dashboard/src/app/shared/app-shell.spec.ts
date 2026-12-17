import { Component, provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AppShellComponent, NavSection } from '@shopivo/shared-ui';
import { beforeEach, describe, expect, it, vi } from 'vitest';

@Component({
  imports: [AppShellComponent],
  template: `
    <sv-app-shell [sections]="sections" [searchSections]="settings" [rail]="true">
      <span shell-header-start>Sklep testowy</span>
      <button shell-header-end>Menu użytkownika</button>
      <h1>Treść panelu</h1>
    </sv-app-shell>
  `,
})
class Host {
  readonly sections: NavSection[] = [{ items: [
    { label: 'Produkty', icon: 'products', link: '/produkty' },
    { label: 'Niedostępny moduł', icon: 'store', soon: true },
  ] }];
  readonly settings: NavSection[] = [{ title: 'Ustawienia', items: [{ label: 'Płatności', icon: 'payments', link: '/platnosci' }] }];
}

describe('AppShellComponent', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideZonelessChangeDetection(), provideRouter([])] }));

  async function render() {
    const fixture = TestBed.createComponent(Host);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const search = el.querySelector<HTMLInputElement>('#sv-nav-search')!;
    async function query(value: string) {
      search.dispatchEvent(new FocusEvent('focus'));
      search.value = value;
      search.dispatchEvent(new Event('input'));
      await fixture.whenStable();
    }
    return { fixture, el, search, query };
  }

  it('keeps global controls in the header and removes unavailable modules', async () => {
    const { el } = await render();
    const header = el.querySelector('header')!;
    expect(header.textContent).toContain('Sklep testowy');
    expect(header.textContent).toContain('Menu użytkownika');
    expect(header.querySelector('#sv-nav-search')).not.toBeNull();
    expect(header.classList.contains('lg:hidden')).toBe(false);
    expect(el.querySelector('nav')?.textContent).not.toContain('Niedostępny moduł');
  });

  it('finds settings even in rail mode and opens the keyboard-selected result', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, el, search, query } = await render();
    await query('platnosci');
    expect(el.querySelector('[role=option]')?.textContent).toContain('Płatności');
    expect(search.getAttribute('aria-activedescendant')).toBe('sv-nav-result-0');
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(navigate).toHaveBeenCalledWith(['/platnosci'], { queryParams: undefined });
  });

  it('handles empty results without pointing to a non-existent option', async () => {
    const { fixture, el, search, query } = await render();
    await query('nic-nie-pasuje');
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    expect(el.querySelector('[role=status]')?.textContent).toContain('Brak wyników');
    expect(search.hasAttribute('aria-activedescendant')).toBe(false);
  });
});
