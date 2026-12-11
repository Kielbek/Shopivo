import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AccountApi, AccountDeletionStatus, SessionStore } from '@shopivo/api-client';
import { of } from 'rxjs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AccountPrivacyComponent } from './account-privacy';

describe('account privacy', () => {
  let status: AccountDeletionStatus;
  const api = {
    deletionStatus: vi.fn(() => of(status)),
    deleteAccount: vi.fn(() => of(undefined)),
    requestAccountDeletion: vi.fn(() => of(undefined)),
    exportMyData: vi.fn(),
  };
  const session = { clear: vi.fn() };

  beforeEach(() => {
    HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };
    HTMLDialogElement.prototype.close ??= function (this: HTMLDialogElement) { this.open = false; };
    Object.values(api).forEach((f) => f.mockClear());
    session.clear.mockClear();
    TestBed.configureTestingModule({
      providers: [provideZonelessChangeDetection(), provideRouter([]), { provide: AccountApi, useValue: api }, { provide: SessionStore, useValue: session }],
    });
  });

  async function render() {
    const f = TestBed.createComponent(AccountPrivacyComponent);
    await f.whenStable();
    f.detectChanges();
    return f;
  }

  function click(el: HTMLElement, text: string) {
    [...el.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!.click();
  }

  it('deletes a team member account after the password and signs out', async () => {
    status = { hasPassword: true, soleOwnerOf: [] };
    const nav = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    const f = await render();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('natychmiastowe i nieodwracalne');
    click(el, 'Usuń konto');
    f.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#del-password')!;
    input.value = 'Haslo-123';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    click(el.querySelector('dialog')!, 'Usuń konto');
    await f.whenStable();
    expect(api.deleteAccount).toHaveBeenCalledWith({ password: 'Haslo-123' });
    expect(session.clear).toHaveBeenCalled();
    expect(nav).toHaveBeenCalledWith(['/logowanie']);
  });

  it('lets the only owner of a store send a request instead', async () => {
    status = { hasPassword: false, soleOwnerOf: [{ tenantId: 't1', name: 'Kwiaciarnia' }] };
    const f = await render();
    const el: HTMLElement = f.nativeElement;
    expect(el.textContent).toContain('jedynym właścicielem: „Kwiaciarnia”');
    click(el, 'Wyślij wniosek');
    f.detectChanges();
    const input = el.querySelector<HTMLInputElement>('#del-email')!;
    input.value = 'ja@example.com';
    input.dispatchEvent(new Event('input'));
    f.detectChanges();
    click(el.querySelector('dialog')!, 'Wyślij wniosek');
    await f.whenStable();
    expect(api.requestAccountDeletion).toHaveBeenCalledWith({ email: 'ja@example.com', note: undefined });
    expect(api.deleteAccount).not.toHaveBeenCalled();
  });
});
