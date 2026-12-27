import { ChangeDetectionStrategy, Component, ViewEncapsulation } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { LogoComponent } from '@shopivo/shared-ui';
import { siteUrl } from '../../shared/site-url';

/** One focused column for account access, registration and verification. */
@Component({
  selector: 'sv-auth-layout',
  imports: [RouterOutlet, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.None,
  template: `
    <main class="sv-auth">
      <div class="sv-auth-inner">
        <a [href]="site('/')" class="sv-auth-brand" aria-label="Sklepoo — strona główna"><sv-logo tone="light" /></a>
        <router-outlet />
      </div>
      <footer class="sv-auth-legal"><span>© {{ year }} Sklepoo</span><a [href]="site('/pomoc')">Pomoc</a><a [href]="site('/kontakt')">Kontakt</a></footer>
    </main>
  `,
  styles: `
    .sv-auth { min-height: 100dvh; background: #050505; color: #f6f6f6; display: flex; flex-direction: column; justify-content: center;
      align-items: center; padding: 32px 24px; font-family: inherit; -webkit-font-smoothing: antialiased; color-scheme: dark; }
    .sv-auth-inner { width: min(100%, 400px); margin: 0 auto; }
    .sv-auth-brand { display: flex; width: max-content; margin: 0 auto 30px; color: #fff; }
    .sv-auth-brand sv-logo > span:last-child { font-size: 30px; letter-spacing: -.06em; gap: 10px; }
    .sv-auth-brand .sv-logo-mark { width: 34px !important; height: 34px !important; }
    .sv-auth-legal { font-size: 11px; color: #888; line-height: 1.5; text-align: center; margin-top: 28px; display: flex; flex-wrap: wrap;
      justify-content: center; gap: 8px 18px; }
    .sv-auth-legal a { text-decoration: underline; text-underline-offset: 3px; }
    .sv-auth a:focus-visible, .sv-auth button:focus-visible { outline: 2px solid #fff; outline-offset: 4px; }

    /* Heading, lead, Google button and divider */
    .sv-auth h1 { font-size: clamp(36px, 4vw, 48px); font-weight: 500; line-height: 1.04; letter-spacing: -.065em; margin: 0 0 12px;
      text-align: center; color: #f6f6f6; }
    .sv-auth h1 + p { font-size: 15px; color: #aaa; line-height: 1.5; margin: 0 0 28px; text-align: center; }
    .sv-auth-google { width: 100%; height: 50px; border-radius: 100px; display: flex; align-items: center; justify-content: center; gap: 12px;
      font-size: 15px; font-weight: 600; background: transparent; color: #fff; border: 1px solid #555; }
    .sv-auth-google:hover { background: #161616; }
    .sv-auth-google svg { width: 19px; height: 19px; flex: none; }
    .sv-auth-or { display: flex; align-items: center; gap: 14px; color: #888; font-size: 12px; margin: 23px 0; }
    .sv-auth-or::before, .sv-auth-or::after { content: ""; height: 1px; background: #333; flex: 1; }

    /* Fields */
    .sv-auth .sv-label { font-size: 13px; color: #e5e5e5; font-weight: 500; }
    .sv-auth .sv-input, .sv-auth .sv-input-outline { width: 100%; min-width: 0; height: 50px; background: #101010; border: 1px solid #3b3b3b;
      color: #fff; border-radius: 12px; padding: 13px 14px; font-size: 16px; box-shadow: none; }
    .sv-auth .sv-input:focus, .sv-auth .sv-input-outline:focus { border-color: #84acf9; outline: none; box-shadow: 0 0 0 3px #548ae333; }
    .sv-auth .sv-input::placeholder { color: #777; }
    .sv-auth .sv-input[aria-invalid="true"] { border-color: #ff8080; }
    .sv-auth .text-danger-ink { color: #ff9a9a; }
    .sv-auth .text-ink-soft, .sv-auth .text-ink-muted, .sv-auth .text-ink { color: #aaa; }
    .sv-auth strong { color: #fff; }
    .sv-auth sv-password-reveal button { color: #b9b9b9; background: none; }
    .sv-auth sv-password-reveal button:hover { color: #fff; background: #ffffff10; }
    .sv-auth .sv-checkbox { accent-color: #fff; width: 16px; height: 16px; background: #101010; border-color: #555; }
    .sv-auth-consent { display: flex; align-items: flex-start; gap: 9px; font-size: 12px; line-height: 1.5; color: #bbb; margin: 16px 0; }
    .sv-auth-consent a { color: #fff; text-decoration: underline; text-underline-offset: 3px; }
    .sv-auth-legal { font-size: 12px; line-height: 1.5; color: #9a9a9a; margin: 10px 0 0; }
    .sv-auth-legal a { color: #ddd; text-decoration: underline; text-underline-offset: 3px; }
    .sv-auth-field-head { display: flex; justify-content: space-between; gap: 12px; align-items: center; }
    .sv-auth-subtle { color: #bbb; font-size: 12px; text-decoration: underline; text-underline-offset: 3px; }
    .sv-auth-subtle:hover { color: #fff; }

    /* Buttons, links and messages */
    .sv-auth button[type="submit"], .sv-auth a.sv-auth-primary { display: flex; align-items: center; justify-content: center; width: 100%; height: 50px; border-radius: 100px; background: var(--color-card); color: #080808;
      border: 0; font-size: 15px; font-weight: 600; box-shadow: none; }
    .sv-auth button[type="submit"]:hover, .sv-auth a.sv-auth-primary:hover { background: #e5e5e5; }
    .sv-auth button[type="submit"]:disabled { background: #333; color: #888; }
    .sv-auth [sv-button][variant="secondary"], .sv-auth [sv-button][variant="ghost"] { background: transparent; color: #fff; border: 1px solid #555;
      border-radius: 100px; height: 50px; width: 100%; }
    .sv-auth [sv-button][variant="secondary"]:hover, .sv-auth [sv-button][variant="ghost"]:hover { background: #161616; }
    .sv-auth .sv-link { color: #fff; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; background: none; }
    .sv-auth-switch { font-size: 14px; text-align: center; color: #aaa; margin: 23px 0 0; }
    .sv-auth-switch a { color: #fff; font-weight: 500; text-decoration: underline; text-underline-offset: 3px; }
    .sv-auth sv-alert { background: #151515 !important; border: 0 !important; border-left: 2px solid #aaa !important; border-radius: 0 !important;
      color: #ddd !important; }
    .sv-auth sv-alert[tone="error"] { border-left-color: #ff8080 !important; }
    .sv-auth sv-alert svg { color: #bbb !important; }

    .sv-auth:has(sv-register-page,sv-login-page) .sv-auth-inner { width:min(100%,416px); }
    .sv-auth :is(sv-register-page,sv-login-page) h1 { font-size:clamp(34px,3vw,44px); font-weight:550; letter-spacing:-.05em; }
    .sv-auth footer.sv-auth-legal { display:flex; flex-wrap:wrap; gap:16px; justify-content:center; margin-top:32px; }
    .sv-auth p.sv-auth-legal { display:block; }
    .sv-auth .sv-auth-switch a { color:#91b8ff; }
    .sv-auth strong { overflow-wrap:anywhere; }
    @media (max-width: 480px) {
      .sv-auth { padding: 28px 22px; }
      .sv-auth-brand { margin-bottom: 24px; }
    }
  `,
})
export class AuthLayout {
  /** Pages of Sklepoo's website (served by the storefront SSR server, not by the panel). */
  protected readonly site = siteUrl;
  protected readonly year = new Date().getFullYear();
}
