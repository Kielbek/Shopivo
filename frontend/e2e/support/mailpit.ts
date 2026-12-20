import { expect } from '@playwright/test';

const MAILPIT = process.env['E2E_MAILPIT_URL'] ?? 'http://localhost:8025';

interface Summary { ID: string; Subject: string; To: { Address: string }[] }

/** Waits for the newest e-mail to {@code to} whose subject contains {@code subject} and returns the first panel link in it. */
export async function linkFromEmail(to: string, subject: string, pathPart: string): Promise<string> {
  let link: string | null = null;
  await expect.poll(async () => {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const list = (await res.json()) as { messages: Summary[] };
    const msg = list.messages.find((m) => m.Subject.includes(subject));
    if (!msg) return null;
    const full = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as { Text: string; HTML: string };
    const match = `${full.Text}\n${full.HTML}`.match(new RegExp(`https?://[^\\s"'<>]*${pathPart}[^\\s"'<>]*`));
    link = match ? match[0].replace(/&amp;/g, '&') : null;
    return link;
  }, { timeout: 30_000, message: `e-mail "${subject}" do ${to}` }).not.toBeNull();
  return link!;
}

/** Waits for the newest e-mail to {@code to} whose subject contains {@code subject} and returns its subject and text. */
export async function emailTo(to: string, subject: string): Promise<{ subject: string; text: string }> {
  let found: { subject: string; text: string } | null = null;
  await expect.poll(async () => {
    const res = await fetch(`${MAILPIT}/api/v1/search?query=${encodeURIComponent(`to:"${to}"`)}`);
    const msg = ((await res.json()) as { messages: Summary[] }).messages.find((m) => m.Subject.includes(subject));
    if (!msg) return null;
    const full = (await (await fetch(`${MAILPIT}/api/v1/message/${msg.ID}`)).json()) as { Text: string };
    found = { subject: msg.Subject, text: full.Text };
    return found;
  }, { timeout: 30_000, message: `e-mail "${subject}" do ${to}` }).not.toBeNull();
  return found!;
}

/** A fresh address per run, so tests never collide with earlier data. */
export function uniqueEmail(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@e2e.sklepo.test`;
}
