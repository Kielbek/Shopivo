import { describe, expect, it } from 'vitest';
import { invitationToken } from './store-picker.page';

const TOKEN = 'Abc_def-1234567890Abc_def-1234567890Abc_def'; // 43 characters, like Tokens.newToken()

describe('invitationToken', () => {
  it('reads the token from the invitation link or takes a bare token', () => {
    expect(invitationToken(`https://panel.sklepo.pl/zaproszenie?token=${TOKEN}`)).toBe(TOKEN);
    expect(invitationToken(`  panel.sklepo.pl/zaproszenie?token=${TOKEN} `)).toBe(TOKEN);
    expect(invitationToken(TOKEN)).toBe(TOKEN);
  });

  it('rejects anything else', () => {
    expect(invitationToken('')).toBeNull();
    expect(invitationToken('https://panel.sklepo.pl/logowanie?token=' + TOKEN)).toBeNull();
    expect(invitationToken('https://panel.sklepo.pl/zaproszenie')).toBeNull();
    expect(invitationToken('jan@firma.pl')).toBeNull();
    expect(invitationToken('<script>')).toBeNull();
  });
});
