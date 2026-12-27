import { RetentionInput } from '@shopivo/api-client';
import { formValue, sameSettings } from './retention-emails.page';

const saved: RetentionInput = {
  welcomeEnabled: true, welcomePercent: 15, welcomeValidDays: 14, welcomeReminder: false,
  winbackEnabled: false, winbackDays: 120, winbackPercent: 0, winbackValidDays: 30,
};

describe('retention e-mail settings form', () => {
  it('keeps values the form offers', () => {
    expect(formValue(saved)).toEqual(saved);
  });

  it('maps values outside the offered options to the defaults', () => {
    const f = formValue({ ...saved, welcomePercent: 33, welcomeValidDays: 45, winbackDays: 200, winbackPercent: 7 });
    expect([f.welcomePercent, f.welcomeValidDays, f.winbackDays, f.winbackPercent]).toEqual([10, 14, 90, 10]);
  });

  it('sees any changed field', () => {
    expect(sameSettings(saved, { ...saved })).toBe(true);
    expect(sameSettings(saved, { ...saved, welcomeReminder: true })).toBe(false);
    expect(sameSettings(saved, { ...saved, winbackDays: 90 })).toBe(false);
  });
});
