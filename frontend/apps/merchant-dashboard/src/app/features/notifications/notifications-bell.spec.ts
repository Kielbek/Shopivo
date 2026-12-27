import { Type, provideZonelessChangeDetection, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { SessionStore, StoresApi } from '@shopivo/api-client';
import { IncomingInvitation } from '@shopivo/shared-models';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { NotificationsBell } from './notifications-bell';
import { NotificationFeed } from './notifications.page';
import { InvitationInbox, expiresIn, timeAgo } from './invitation-inbox';

const NOW = Date.parse('2026-12-10T12:00:00Z');

function invitation(id: string, storeName: string): IncomingInvitation {
  return {
    id, tenantId: 't-' + id, storeName, role: 'MANAGER', roleLabel: 'Menedżer', invitedByName: 'Anna Kowalska',
    createdAt: new Date(Date.now() - 2 * 3_600_000).toISOString(), expiresAt: new Date(Date.now() + 6.5 * 86_400_000).toISOString(),
  };
}

describe('timeAgo / expiresIn', () => {
  it('describes how old an invitation is and when it expires', () => {
    expect(timeAgo('2026-12-10T11:59:40Z', NOW)).toBe('przed chwilą');
    expect(timeAgo('2026-12-10T11:35:00Z', NOW)).toBe('25 min temu');
    expect(timeAgo('2026-12-10T09:00:00Z', NOW)).toBe('3 godz. temu');
    expect(timeAgo('2026-12-09T09:00:00Z', NOW)).toBe('wczoraj');
    expect(timeAgo('2026-12-06T09:00:00Z', NOW)).toBe('4 dni temu');
    expect(expiresIn('2026-12-16T18:00:00Z', NOW)).toBe('ważne jeszcze 6 dni');
    expect(expiresIn('2026-12-11T18:00:00Z', NOW)).toBe('wygasa jutro');
    expect(expiresIn('2026-12-10T18:00:00Z', NOW)).toBe('wygasa dziś');
  });
});

describe('NotificationsBell', () => {
  let api: { myInvitations: ReturnType<typeof vi.fn>; acceptInvitationById: ReturnType<typeof vi.fn>; declineInvitation: ReturnType<typeof vi.fn> };

  beforeEach(() => {
    api = {
      myInvitations: vi.fn(() => of([invitation('a', 'Kwiaciarnia Róża'), invitation('b', 'Sklep Rowerowy')])),
      acceptInvitationById: vi.fn(() => of({ tenantId: 't-a' })),
      declineInvitation: vi.fn(() => of(undefined)),
    };
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]),
        { provide: StoresApi, useValue: api },
        { provide: SessionStore, useValue: { user: signal({ id: 'u1', email: 'ola@example.com', firstName: 'Ola', lastName: '' }) } }],
    });
  });

  async function render<T>(component: Type<T>) {
    // The bell and the notifications page load the invitations; the feed on its own only shows them
    if (component !== (NotificationsBell as Type<unknown>)) await TestBed.inject(InvitationInbox).refresh();
    const fixture = TestBed.createComponent(component);
    await fixture.whenStable();
    const el = fixture.nativeElement as HTMLElement;
    const text = () => el.textContent?.replace(/\s+/g, ' ').trim() ?? '';
    const button = (label: string) => [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === label)!;
    return { fixture, el, text, button };
  }

  it('links to the notifications page and shows the number of pending invitations', async () => {
    const { fixture, el, text } = await render(NotificationsBell);
    const trigger = el.querySelector('a[aria-expanded]') as HTMLAnchorElement;
    expect(trigger.getAttribute('aria-label')).toBe('Powiadomienia (2)');
    expect(trigger.getAttribute('href')).toBe('/powiadomienia');
    expect(trigger.getAttribute('aria-expanded')).toBe('false');

    // The preview opens on hover or, from the keyboard, with the down arrow
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(text()).toContain('Zaproszenia do zespołu (2)');
    expect(text()).toContain('Wszystkie powiadomienia');

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await fixture.whenStable();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(text()).not.toContain('Wszystkie powiadomienia');
  });

  it('lists the invitations on the notifications page', async () => {
    const { text } = await render(NotificationFeed);
    expect(text()).toContain('Anna Kowalska zaprasza Cię do zespołu sklepu Kwiaciarnia Róża');
    expect(text()).toContain('Rola: Menedżer · 2 godz. temu · ważne jeszcze 6 dni');
    expect(text()).toContain('Sklep Rowerowy');
  });

  it('accepts an invitation and opens the store', async () => {
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const { fixture, text, button } = await render(NotificationFeed);
    button('Dołącz do zespołu').click();
    await fixture.whenStable();
    expect(api.acceptInvitationById).toHaveBeenCalledWith('a');
    expect(navigate).toHaveBeenCalledWith(['/sklep', 't-a']);
    expect(text()).not.toContain('Kwiaciarnia Róża');
    expect(text()).toContain('Sklep Rowerowy');
  });

  it('asks before declining', async () => {
    const { fixture, text, button } = await render(NotificationFeed);
    button('Odrzuć').click();
    await fixture.whenStable();
    expect(api.declineInvitation).not.toHaveBeenCalled();
    expect(text()).toContain('Odrzucić zaproszenie?');
    button('Odrzuć').click();
    await fixture.whenStable();
    expect(api.declineInvitation).toHaveBeenCalledWith('a');
    expect(text()).not.toContain('Kwiaciarnia Róża');
  });
});
