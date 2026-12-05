import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { LogoComponent } from '@shopivo/shared-ui';

/**
 * Sign-in, registration and token flows: the form on the left (logo, way back to the home page, footer), Sklepo's
 * illustration on the right (hidden on narrow screens). The styles below give every auth page the same large heading,
 * taller fields and black pill submit button, so the pages themselves keep the shared form components.
 */
@Component({
  selector: 'sv-auth-layout',
  imports: [RouterOutlet, RouterLink, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <div class="sv-auth">
      <section class="sv-auth-left">
        <header class="sv-auth-top">
          <a routerLink="/" aria-label="Sklepo — strona główna"><sv-logo /></a>
          <a routerLink="/" class="sv-auth-back">← Strona główna</a>
        </header>
        <main class="sv-auth-main"><div class="sv-auth-form"><router-outlet /></div></main>
        <footer class="sv-auth-footer"><span>© Sklepo</span><span>Platforma sklepów internetowych</span></footer>
      </section>
      <aside class="sv-auth-visual" aria-label="O platformie Sklepo">
        <div class="sv-auth-copy">
          <span class="sv-auth-eyebrow">Twój biznes online</span>
          <h2>Wszystko zaczyna się<br />od Twojego sklepu.</h2>
          <p>Od pierwszego produktu do kolejnego zamówienia. Twoja sprzedaż w jednym miejscu.</p>
        </div>
        <img class="sv-auth-art" src="/_sklepo/logowanie.webp" width="927" height="700" alt="Ilustracja sklepu internetowego, przesyłki i produktów" />
        <a routerLink="/" class="sv-auth-note">Poznaj możliwości platformy Sklepo</a>
      </aside>
    </div>
  `,
  styles: `
    .sv-auth { max-width: 1600px; margin: 0 auto; min-height: 100dvh; padding: 28px 40px; display: grid; gap: 40px;
      grid-template-columns: minmax(400px, .88fr) minmax(0, 1.12fr); background: #fff; color: #161616; }
    .sv-auth-left { display: flex; flex-direction: column; min-width: 0; }
    .sv-auth-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
    .sv-auth-back { font-size: 13px; color: #555; text-underline-offset: 4px; }
    .sv-auth-back:hover { color: #111; text-decoration: underline; }
    .sv-auth-main { flex: 1; display: grid; place-items: center; padding: 44px 20px; }
    .sv-auth-form { width: 100%; max-width: 388px; }
    .sv-auth-footer { display: flex; flex-wrap: wrap; justify-content: space-between; gap: 14px; font-size: 12px; color: #777; }
    .sv-auth-visual { position: relative; min-width: 0; border-radius: 26px; background: #f6f5f2; display: flex; flex-direction: column;
      align-items: center; justify-content: center; gap: 18px; padding: clamp(24px, 4vw, 64px); }
    .sv-auth-copy { width: 100%; max-width: 540px; }
    .sv-auth-eyebrow { font-size: 12px; font-weight: 600; letter-spacing: .08em; text-transform: uppercase; color: #555; }
    .sv-auth-visual h2 { font-size: clamp(28px, 3vw, 48px); font-weight: 700; line-height: 1.06; letter-spacing: -1.8px; margin: 12px 0; }
    .sv-auth-visual p { font-size: 15px; line-height: 1.6; color: #5e5e5e; }
    .sv-auth-art { width: 100%; max-width: 620px; height: auto; aspect-ratio: 1.48; object-fit: contain; }
    .sv-auth-note { font-size: 12px; color: #666; text-underline-offset: 4px; }
    .sv-auth-note:hover { color: #111; text-decoration: underline; }

    /* The pages inside: heading, lead, fields and submit button as in the sign-in design */
    .sv-auth-form h1 { font-size: 42px; font-weight: 700; line-height: 1.08; letter-spacing: -2.2px; color: #161616; }
    .sv-auth-form h1 + p { margin-top: 10px; font-size: 15px; line-height: 1.6; color: #626262; }
    .sv-auth-form .sv-label { font-size: 13px; font-weight: 600; color: #161616; }
    .sv-auth-form .sv-input-outline { height: 48px; border-radius: 10px; border-color: #d9d9d9; padding-inline: 14px; font-size: 14px; }
    .sv-auth-form .sv-input-outline[aria-invalid="true"] { border-color: var(--color-danger); }
    .sv-auth-form button[type="submit"], .sv-auth-form a.sv-auth-primary { height: 50px; font-size: 14px; font-weight: 600; background: #111; color: #fff; }
    .sv-auth-form button[type="submit"]:hover, .sv-auth-form a.sv-auth-primary:hover { background: #333; }
    .sv-auth-form button[type="submit"]:disabled { background: #dadad6; color: #7c7c78; }
    .sv-auth-form a, .sv-auth-form .sv-link { text-underline-offset: 4px; }
    .sv-auth-form .sv-link { color: #111; font-weight: 600; text-decoration: underline; }

    @media (min-width: 1600px) { .sv-auth { padding-block: 40px; } }
    @media (max-width: 900px) {
      .sv-auth { display: block; max-width: 650px; padding: 24px; }
      .sv-auth-left { min-height: calc(100dvh - 48px); }
      .sv-auth-visual { display: none; }
      .sv-auth-main { padding: 48px 0; }
    }
    @media (max-width: 380px) {
      .sv-auth { padding: 18px; }
      .sv-auth-back { font-size: 11px; }
      .sv-auth-form h1 { font-size: 36px; }
    }
  `,
})
export class AuthLayout {}
