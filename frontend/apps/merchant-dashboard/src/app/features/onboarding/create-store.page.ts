import { TopBar } from './top-bar';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, SessionStore, StoresApi, StorefrontAdminApi, TenantApi } from '@shopivo/api-client';
import { SellerType, SlugAvailability, StoreIndustry } from '@shopivo/shared-models';
import { ButtonComponent, IllustrationComponent, InfoTipComponent, ToastService, icons, slugify } from '@shopivo/shared-ui';
import { catchError, debounceTime, distinctUntilChanged, filter, firstValueFrom, of, switchMap, tap } from 'rxjs';
import { TEMPLATES } from '@shopivo/landing';
import { metaOf, STYLE_LABELS } from '../storefront/theme-meta';
import { IndustryPickerComponent } from '../store/industry-picker';
import { industryLabels } from '../catalog/industries';

const SLUG_PATTERN = /^[a-z0-9](?:[a-z0-9-]{1,38}[a-z0-9])$/;
const POSTAL = /^\d{2}-\d{3}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SLUG_REASONS: Record<string, string> = {
  INVALID: 'Użyj 3–40 znaków: małe litery, cyfry i myślniki (nie na początku i końcu).',
  RESERVED: 'Ten adres jest zarezerwowany. Wybierz inny.',
  TAKEN: 'Ten adres jest już zajęty. Wybierz inny.',
};

/** Polish NIP checksum (same rule as the server). */
export function isValidNip(value: string): boolean {
  const nip = value.replace(/[\s-]/g, '');
  if (!/^\d{10}$/.test(nip)) return false;
  const w = [6, 5, 7, 2, 3, 4, 5, 6, 7];
  const sum = w.reduce((s, x, i) => s + x * Number(nip[i]), 0);
  return sum % 11 !== 10 && sum % 11 === Number(nip[9]);
}

type Step = 'name' | 'industry' | 'theme' | 'company' | 'orders';
const STEPS: Step[] = ['name', 'industry', 'theme', 'company', 'orders'];

/**
 * First-run store wizard: one question per screen on a quiet background — name and address, industry, optional template, company details
 * (needed by law before publishing; can be skipped) and where order notifications go. The store is created at the end.
 */
@Component({
  selector: 'sv-create-store-page',
  imports: [RouterLink, LucideDynamicIcon, ButtonComponent, IllustrationComponent, TopBar, InfoTipComponent, IndustryPickerComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { class: 'flex min-h-dvh flex-col bg-canvas' },
  styles: `
    .wizard { display:grid; grid-template-columns:clamp(252px,22vw,320px) minmax(0,1fr); min-height:calc(100dvh - 4rem); background:var(--nav-bg); }
    .rail { position:sticky; top:4rem; height:calc(100dvh - 4rem); overflow:auto; display:flex; flex-direction:column; padding:36px 24px; color:white; }
    sv-top-bar { position:sticky; top:0; z-index:20; }
    .rail h2 { margin:6px 12px 20px; font-size:12px; font-weight:550; color:#a5abab; }
    .rail li { margin-bottom:6px; position:relative; }
    .rail button { display:flex; text-align:left; align-items:center; gap:14px; padding:12px; width:100%; min-height:64px; border-radius:14px; color:#adb3b4; font-size:15px; }
    .rail button:enabled:hover { background:#1b1e1e; }
    .rail b { width:30px; height:30px; display:grid; place-items:center; flex:none; border-radius:50%; font-size:13px;
      border:1px solid #444949; font-weight:500; }
    .rail .past { color:#eee; }
    .rail .past b { background:#24344a; border-color:transparent; color:#99c1ff; }
    .rail [aria-current] { color:#fff; font-weight:550; background:#252828; }
    .rail [aria-current] b { background:#3066d9; border-color:transparent; color:white; }
    .rail small { display:block; font-size:12px; font-weight:400; margin-top:3px; overflow:hidden; text-overflow:ellipsis; white-space:nowrap; color:#b3bbbb; }
    .privacy { margin-top:auto; padding:40px 12px 0; color:#aab1b1; display:flex; gap:10px; font-size:13px; line-height:1.55; }
    .privacy svg { flex:none; margin-top:2px; }
    .workspace { display:flex; flex-direction:column; margin:0 10px 10px 0; background:#fafafa; border-radius:24px; min-width:0; }
    .workspace header { display:flex; justify-content:space-between; align-items:center; padding:24px 36px; gap:16px; }
    .workspace header a { display:inline-flex; gap:8px; align-items:center; font-size:14px; color:#45494f; }
    .workspace header a:hover { color:#164bb7; }
    .meter { display:flex; align-items:center; gap:14px; color:#53565b; font-size:13px; font-weight:500; }
    .meter div { display:flex; gap:4px; }
    .meter i { width:26px; height:4px; border-radius:6px; background:#dedfe2; }
    .meter .reached { background:#2e62cf; }
    .wizard form { display:flex; flex:1; flex-direction:column; min-width:0; }
    .fields { width:min(100%,620px); margin:auto; padding:24px 36px 52px; }
    .fields.wide { width:min(100%,942px); }
    .wizard h1 { outline:none; font-size:clamp(28px,3vw,40px); line-height:1.12; letter-spacing:-.05em; font-weight:600; text-wrap:balance; }
    .wizard h1 + p { font-size:16px; line-height:1.5; color:#62676e; margin-top:12px; max-width:58ch; }
    .wizard input { scroll-margin-block:110px; }
    .wizard input.big { border-radius:12px; border:1px solid #d6d8dd; background:white; min-width:0; font-size:16px; padding-left:15px; }
    .wizard input.big:focus { border-color:#2b62c7; box-shadow:0 0 0 3px #396edd1a; }
    .wizard input[aria-invalid=true] { border-color:#ca3636; }
    .address span { max-width:52%; overflow:hidden; text-overflow:ellipsis; border-radius:0 12px 12px 0; border:1px solid #d6d8dd; border-left:0; background:#eff0f2; color:#555962; }
    .wizard .actions { margin-top:auto; padding:20px 36px; border-top:1px solid #e3e5e8; display:flex; gap:14px; align-items:center; }
    .actions button { font-size:14px; }
    .actions button[type=submit] { background:#101112; color:white; min-width:138px; }
    .actions button[type=submit]:hover { background:#292d31; }
    .actions .later:hover { text-decoration:underline; }
    .mark { width:144px; height:90px; margin:0 0 20px -20px; }
    .summary { border:1px solid #dedfe3; background:white; border-radius:16px; padding:20px; font-size:14px; margin-top:24px; }
    .summary dl { row-gap:12px; margin-top:16px; }
    .summary dd { overflow-wrap:anywhere; }
    .themes { display:grid; grid-template-columns:repeat(3,minmax(0,1fr)); gap:18px; margin-top:28px; }
    .themes button { position:relative; border:1px solid #dedfe3; background:white; border-radius:16px; overflow:hidden; text-align:left; }
    .themes button:hover { border-color:#8fa4bf; }
    .themes button[aria-pressed=true] { border-color:#235ec9; box-shadow:0 0 0 2px #235ec9; }
    .themes img { width:100%; height:auto; border-bottom:1px solid #eee; }
    .themes strong { display:block; padding:14px 14px 2px; font-size:15px; }
    .themes small { display:block; padding:0 14px 14px; color:#626971; font-size:12px; }
    .themes .choice { background:#235ec9; color:white; position:absolute; right:8px; top:8px; border-radius:50%; padding:6px; }
    .themes .match { color:#2356ae; font-weight:600; }
    @media (max-width:1000px) { .themes {grid-template-columns:repeat(2,minmax(0,1fr))} }
    @media (min-width:801px) {
      .actions { position:sticky; bottom:0; background:#fafafa; border-radius:0 0 24px 24px; z-index:2; }
    }
    @media (max-width:800px) {
      .rail { display:none; }
      .wizard { display:flex; background:#fafafa; }
      .wizard .workspace { width:100%; margin:0; border-radius:0; }
      .workspace header { padding:20px; }
      .meter { flex:1; gap:10px; }
      .meter div { flex:1; }
      .meter i { flex:1; }
      .fields { padding:18px 20px 36px; margin:0 auto; }
      .themes { gap:12px; }
      .wizard .actions { flex-wrap:wrap; gap:6px; padding:16px 16px max(16px,env(safe-area-inset-bottom)); }
      .wizard .actions .later { width:100%; order:3; padding:8px; }
      .wizard .actions [type=submit] { min-width:112px; }
      .mark { width:112px; height:70px; margin-left:-15px; }
      .summary { padding:15px; }
    }
    .step-in { animation: step-in 260ms cubic-bezier(.2,.7,.2,1) both; }
    @keyframes step-in { from { opacity: 0; transform: translateY(10px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .step-in { animation: none; } }
    .big { height:3rem; padding-right:1rem; }
    .seller-pill { height: 2.75rem; border-radius: 999px; border: 1px solid var(--color-line-strong); background: var(--color-card);
      font-size: 14px; font-weight: 500; color: var(--color-ink-soft); transition: border-color .15s, color .15s, box-shadow .15s; }
    .seller-pill:hover { color: var(--color-ink); }
    .seller-pill.is-on { border-color: var(--color-ink); color: var(--color-ink); box-shadow: 0 0 0 1px var(--color-ink); }
  `,
  template: `
    <sv-top-bar />
    <main [class]="creating() ? 'flex justify-center px-4 pt-20' : 'wizard'">
      @if (creating()) {
        <section class="step-in w-full max-w-md text-center" aria-live="polite">
          <span class="mx-auto flex size-14 items-center justify-center rounded-full bg-card text-primary shadow-sm"><svg [lucideIcon]="icons.store" [size]="26" /></span>
          <h1 tabindex="-1" class="mt-5 text-[26px] font-semibold tracking-[-0.02em] text-ink">Tworzymy Twój sklep…</h1>
          <ul class="mx-auto mt-6 w-fit space-y-2 text-left text-[14px]">
            @for (p of progress(); track p.label) {
              <li class="flex items-center gap-2.5" [class]="p.done ? 'text-ink' : 'text-ink-muted'">
                <span class="flex size-5 items-center justify-center rounded-full" [class]="p.done ? 'bg-success text-white' : 'border border-line-strong'">
                  @if (p.done) {<svg [lucideIcon]="icons.check" [size]="12" />}</span>{{ p.label }}
              </li>
            }
          </ul>
        </section>
      } @else {
        <nav class="rail" aria-label="Etapy zakładania sklepu">
          <h2>Twój nowy sklep</h2>
          <ol>
            @for (label of labels; track label; let i = $index) {
              <li><button type="button" [class.past]="i < index()" [disabled]="i >= index()"
                [attr.aria-current]="i === index() ? 'step' : null" (click)="go(i - index())">
                <b>@if (i < index()) {<svg [lucideIcon]="icons.check" [size]="16" />} @else { {{ i + 1 }} }</b>
                <span class="min-w-0">{{ label }}@if (i <= index() && summaries()[i]) {<small>{{ summaries()[i] }}</small>}</span>
              </button></li>
            }
          </ol>
          <p class="privacy"><svg [lucideIcon]="icons.lock" [size]="16" />Sklep pozostanie prywatny do momentu publikacji.</p>
        </nav>
        <div class="workspace">
          <header>
            <div class="meter" role="progressbar" aria-label="Postęp konfiguracji" [attr.aria-valuenow]="index() + 1" aria-valuemin="1" [attr.aria-valuemax]="steps.length">
              Krok {{ index() + 1 }} z {{ steps.length }}
              <div>@for (item of steps; track item; let i = $index) {<i [class.reached]="i <= index()"></i>}</div>
            </div>
            <a routerLink="/sklepy">Wyjdź <svg [lucideIcon]="icons.close" [size]="17" /></a>
          </header>
          <form (submit)="$event.preventDefault(); next()" novalidate>
            <div class="fields step-in" [class.wide]="step() === 'industry' || step() === 'theme'">
          @switch (step()) {
            @case ('name') {
              <sv-illustration class="mark" name="store" />
              <h1 tabindex="-1" class="text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">Jak nazywa się Twój sklep?</h1>
              <p class="mt-2 text-[15px] text-ink-soft">Podaj nazwę, którą zobaczą klienci. Na jej podstawie zaproponujemy adres sklepu.</p>
              <label class="mt-8 block text-sm font-medium" for="name">Nazwa sklepu</label>
              <input #first id="name" class="sv-input big mt-2" maxlength="150" autocomplete="organization" placeholder="np. Pracownia Ceramiki Glina"
                [value]="name()" (input)="setName($any($event.target).value)" [attr.aria-invalid]="!!errors()['name']" aria-describedby="name-err" />
              @if (errors()['name']; as e) {<p id="name-err" class="mt-2 text-[13px] text-danger-ink">{{ e }}</p>}
              <div class="mt-5">
                <label class="text-[13px] font-medium text-ink" for="slug">Adres sklepu w internecie</label>
                <div class="address mt-2 flex">
                  <input id="slug" class="sv-input big !rounded-r-none !pr-1" maxlength="40" spellcheck="false" autocapitalize="off" [value]="slug()"
                    (input)="setSlug($any($event.target).value)" [attr.aria-invalid]="!!slugError()" aria-describedby="slug-hint" />
                  <span class="inline-flex h-12 items-center whitespace-nowrap rounded-r-full bg-line/70 pl-3 pr-4 text-[14px] text-ink-muted">.{{ domain() }}</span>
                </div>
                <p id="slug-hint" class="mt-2 flex items-center gap-1.5 text-[13px]" [class]="slugError() ? 'text-danger-ink' : available() ? 'text-success-ink' : 'text-ink-muted'">
                  @if (available() && !slugError()) {<svg [lucideIcon]="icons.check" [size]="14" />}
                  {{ slugError() ?? (checking() ? 'Sprawdzamy dostępność…' : available() ? 'Adres jest wolny.' : 'Własną domenę podłączysz później.') }}
                </p>
              </div>
            }
            @case ('industry') {
              <h1 tabindex="-1" class="text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">Co będziesz sprzedawać?</h1>
              <p class="mt-2 text-[15px] text-ink-soft">Wybierz do pięciu branż. Główna pomoże nam dobrać szablon i podpowiedzieć warianty produktów.</p>
              <sv-industry-picker class="mt-8 block" [wide]="true" [onboarding]="true" [(value)]="industries" />
            }
            @case ('theme') {
              <h1 tabindex="-1">Wybierz wygląd sklepu</h1>
              <p class="mt-2 text-[15px] text-ink-soft">Zacznij od gotowego szablonu. Zdjęcia, kolory i układ dopasujesz później w edytorze.</p>
              <div class="themes" role="group" aria-label="Szablony sklepu">
                @for (t of themes(); track t.code) {
                  <button type="button" [attr.aria-pressed]="selected()?.code === t.code"
                    (click)="themeCode.set(themeCode() === t.code ? null : t.code)">
                    <img [src]="'/_sklepo/szablony/' + t.code + '.webp'" alt="" width="800" height="538">
                    @if (selected()?.code === t.code) {<span class="choice"><svg [lucideIcon]="icons.check" [size]="16" /></span>}
                    <strong>{{ t.name }}</strong>
                    <small [class.match]="t.match">{{ t.match ? 'Dla Twojej branży' : t.style }}</small>
                  </button>
                }
              </div>
            }
            @case ('company') {
              <h1 tabindex="-1" class="flex items-center gap-1.5 text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">Kto sprzedaje?
                <sv-info-tip label="Po co te dane?" title="Po co te dane?"
                  text="Prawo wymaga, by sklep internetowy pokazywał dane sprzedawcy: imię i nazwisko lub nazwę firmy, adres, a firmy — także NIP. Wstawimy je do stopki, regulaminu i e-maili. Bez nich sklepu nie da się opublikować — ale możesz je uzupełnić później w Ustawieniach." /></h1>
              <p class="mt-2 text-[15px] text-ink-soft">Dane sprzedawcy są potrzebne do publikacji sklepu. Możesz je też uzupełnić później.</p>
              <div class="mt-8 grid gap-2 sm:grid-cols-3" role="radiogroup" aria-label="Kto sprzedaje">
                @for (o of sellerOptions; track o.value) {
                  <button type="button" role="radio" class="seller-pill" [class.is-on]="sellerType() === o.value" [attr.aria-checked]="sellerType() === o.value"
                    (click)="setSellerType(o.value)">{{ o.label }}</button>
                }
              </div>
              @if (sellerType() === 'BUSINESS_FOREIGN') {
                <p class="mt-6 rounded-[12px] bg-card px-4 py-3.5 text-[14px] text-ink-soft shadow-[0_1px_2px_rgba(15,18,16,0.05)]">
                  Kraj rejestracji, numer VAT i adres firmy zagranicznej uzupełnisz po założeniu sklepu w <b class="font-medium text-ink">Ustawienia → Dane firmy</b>.
                  Numer z UE sprawdzimy tam w systemie VIES.
                </p>
              } @else {
              <div class="mt-6 grid gap-4 sm:grid-cols-2">
                <div class="sm:col-span-2">
                  <label class="text-[13px] font-medium text-ink" for="legal">{{ sellerType() === 'PRIVATE' ? 'Imię i nazwisko' : 'Pełna nazwa firmy' }}</label>
                  <input #first id="legal" class="sv-input big mt-1.5" maxlength="255" [attr.autocomplete]="sellerType() === 'PRIVATE' ? 'name' : 'organization'"
                    [placeholder]="sellerType() === 'PRIVATE' ? 'np. Anna Nowak' : 'np. Pracownia Glina Anna Nowak'"
                    [value]="company().legalCompanyName" (input)="patch('legalCompanyName', $any($event.target).value)" />
                </div>
                @if (sellerType() === 'BUSINESS_PL') {
                <div>
                  <label class="text-[13px] font-medium text-ink" for="nip">NIP</label>
                  <input id="nip" class="sv-input big mt-1.5" maxlength="13" inputmode="numeric" placeholder="000-000-00-00" [attr.aria-invalid]="!!errors()['taxId']"
                    [value]="company().taxId" (input)="patch('taxId', $any($event.target).value)" />
                  @if (errors()['taxId']; as e) {<p class="sv-error-text mt-1.5">{{ e }}</p>}
                </div>
                }
                <div>
                  <label class="text-[13px] font-medium text-ink" for="phone">Telefon <span class="font-normal text-ink-muted">(opcjonalnie)</span></label>
                  <input id="phone" type="tel" class="sv-input big mt-1.5" maxlength="30" autocomplete="tel" placeholder="+48 600 000 000"
                    [value]="company().phone" (input)="patch('phone', $any($event.target).value)" />
                  @if (errors()['phone']; as e) {<p class="sv-error-text mt-1.5">{{ e }}</p>}
                </div>
                <div class="sm:col-span-2">
                  <label class="text-[13px] font-medium text-ink" for="street">Ulica i numer</label>
                  <input id="street" class="sv-input big mt-1.5" maxlength="200" autocomplete="address-line1" placeholder="np. ul. Długa 5/2"
                    [value]="company().addressLine1" (input)="patch('addressLine1', $any($event.target).value)" />
                </div>
                <div>
                  <label class="text-[13px] font-medium text-ink" for="postal">Kod pocztowy</label>
                  <input id="postal" class="sv-input big mt-1.5" maxlength="6" inputmode="numeric" autocomplete="postal-code" placeholder="00-000" [attr.aria-invalid]="!!errors()['postalCode']"
                    [value]="company().postalCode" (input)="setPostal($any($event.target))" />
                  @if (errors()['postalCode']; as e) {<p class="sv-error-text mt-1.5">{{ e }}</p>}
                </div>
                <div>
                  <label class="text-[13px] font-medium text-ink" for="city">Miejscowość</label>
                  <input id="city" class="sv-input big mt-1.5" maxlength="100" autocomplete="address-level2"
                    [value]="company().city" (input)="patch('city', $any($event.target).value)" />
                </div>
              </div>
              }
              @if (errors()['company']; as e) {<p class="sv-error-text mt-3" role="alert">{{ e }}</p>}
            }
            @case ('orders') {
              <h1 tabindex="-1" class="text-[28px] font-semibold leading-9 tracking-[-0.02em] text-ink">Gdzie wysyłać powiadomienia?</h1>
              <p class="mt-2 text-[15px] text-ink-soft">Na ten adres wyślemy informacje o nowych zamówieniach. Możesz użyć innego adresu niż do logowania.</p>
              <label class="mt-6 block text-[13px] font-medium" for="orderEmail">E-mail do powiadomień o zamówieniach</label>
              <input #first id="orderEmail" type="email" class="sv-input big mt-1.5" maxlength="320" autocomplete="email"
                [value]="orderEmail()" (input)="orderEmail.set($any($event.target).value); clearErrors('orderEmail')" [attr.aria-invalid]="!!errors()['orderEmail']" />
              @if (errors()['orderEmail']; as e) {<p class="sv-error-text mt-2">{{ e }}</p>}
              <label class="mt-6 flex cursor-pointer items-center justify-between gap-4 rounded-[12px] bg-card px-4 py-3.5 shadow-[0_1px_2px_rgba(15,18,16,0.05)]">
                <span>
                  <span class="block text-[14px] font-medium text-ink">Ceny w sklepie podaję z VAT (brutto)</span>
                  <span class="block text-[13px] text-ink-muted">Tak robi większość sklepów dla klientów indywidualnych. Wyłącz, jeśli wpisujesz ceny netto.</span>
                </span>
                <input type="checkbox" role="switch" class="sv-switch shrink-0" [checked]="pricesIncludeTax()" (change)="pricesIncludeTax.set($any($event.target).checked)" />
              </label>
              <div class="summary">
                <p class="font-medium text-ink">Podsumowanie</p>
                <dl class="mt-2 grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1 text-ink-soft">
                  <dt>Sklep</dt><dd class="break-all text-ink">{{ name().trim() }} · {{ slug() }}.{{ domain() }}</dd>
                  <dt>{{ industries().length > 1 ? 'Branże' : 'Branża' }}</dt><dd class="text-ink">{{ industryLabel() ?? 'nie wybrano' }}</dd>
                  <dt>Szablon</dt><dd class="text-ink">{{ selected()?.name ?? 'Wybierzesz później' }}</dd>
                  <dt>Sprzedawca</dt><dd class="text-ink">{{ companyFilled() ? company().legalCompanyName : sellerType() === 'BUSINESS_FOREIGN' ? 'firma z zagranicy — uzupełnisz w Ustawieniach' : 'uzupełnisz później' }}</dd>
                </dl>
              </div>
            }
          }

          @if (error(); as e) {<p class="mt-5 rounded-[10px] bg-danger-soft px-4 py-3 text-[13px] text-danger-ink" role="alert">{{ e }}</p>}

            </div>
            <div class="actions">
            @if (index() > 0) {
              <button sv-button type="button" variant="ghost" size="lg" (click)="go(-1)"><svg [lucideIcon]="icons.arrowLeft" />Wstecz</button>
            }
            <span class="flex-1"></span>

            @if (step() === 'company') {
              <button type="button" class="later px-2 text-[14px] text-ink-soft hover:text-ink" (click)="skipCompany()">Uzupełnię później</button>
            }
            <button sv-button type="submit" size="lg" class="min-w-36" [variant]="step() === 'orders' ? 'accent' : 'primary'">
              {{ step() === 'orders' ? 'Utwórz sklep' : (step() === 'theme' && !selected()) || (step() === 'industry' && !industries().length) ? 'Pomiń' : 'Dalej' }}<svg [lucideIcon]="icons.arrowRight" />
            </button>
          </div>
          </form>
        </div>
      }
    </main>
  `,
})
export class CreateStorePage {
  private readonly api = inject(StoresApi);
  private readonly storefront = inject(StorefrontAdminApi);
  private readonly tenantApi = inject(TenantApi);
  private readonly session = inject(SessionStore);
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly icons = icons;
  protected readonly steps = STEPS;
  private readonly firstInput = viewChild<ElementRef<HTMLInputElement>>('first');

  protected readonly config = toSignal(this.api.config().pipe(catchError(() => of(null))), { initialValue: null });
  protected readonly domain = computed(() => this.config()?.platformDomain ?? 'shopivo.pl');

  protected readonly index = signal(0);
  protected readonly step = computed(() => STEPS[this.index()]);
  protected readonly name = signal('');
  protected readonly slug = signal('');
  protected slugEdited = false;
  protected readonly industries = signal<StoreIndustry[]>([]);
  protected readonly company = signal({ legalCompanyName: '', taxId: '', phone: '', addressLine1: '', postalCode: '', city: '' });
  protected readonly sellerOptions: { value: SellerType; label: string }[] = [
    { value: 'PRIVATE', label: 'Osoba prywatna' }, { value: 'BUSINESS_PL', label: 'Firma w Polsce' }, { value: 'BUSINESS_FOREIGN', label: 'Firma z zagranicy' },
  ];
  protected readonly sellerType = signal<SellerType>('BUSINESS_PL');
  protected readonly orderEmail = signal(this.session.user()?.email ?? '');
  protected readonly pricesIncludeTax = signal(true);
  protected readonly errors = signal<Record<string, string>>({});
  protected readonly error = signal<string | null>(null);
  protected readonly availability = signal<SlugAvailability | null>(null);
  protected readonly checking = signal(false);
  protected readonly creating = signal(false);
  protected readonly progress = signal<{ label: string; done: boolean }[]>([]);

  protected readonly industryLabel = computed(() => industryLabels(this.industries()) || null);
  protected readonly labels = ['Nazwa i adres', 'Branża', 'Szablon', 'Sprzedawca', 'Zamówienia'];
  protected readonly themeCode = signal<string | null>(null);
  protected readonly themes = computed(() => {
    const primary = this.industries()[0];
    return TEMPLATES.map(t => {
      const meta = metaOf(t.code.toUpperCase());
      return { code: t.code, name: t.name.split(' — ')[0], style: STYLE_LABELS[meta.style],
        match: !!primary && meta.industries.includes(primary) };
    }).sort((a, b) => Number(b.match) - Number(a.match));
  });
  protected readonly selected = computed(() => this.themes().find(t => t.code === this.themeCode()));
  protected readonly summaries = computed(() => [this.name().trim(), this.industryLabel(),
    this.selected()?.name, this.company().legalCompanyName, this.orderEmail()]);
  protected readonly available = computed(() => {
    const a = this.availability();
    return !!a && a.available && a.slug === this.slug();
  });
  protected readonly slugError = computed(() => {
    const a = this.availability();
    if (a && !a.available && a.slug === this.slug()) return SLUG_REASONS[a.reason ?? 'INVALID'];
    if (this.slug() && !SLUG_PATTERN.test(this.slug()) && this.errors()['slug']) return SLUG_REASONS['INVALID'];
    return this.errors()['slug'] || null;
  });
  protected readonly companyFilled = computed(() => this.sellerType() !== 'BUSINESS_FOREIGN'
    && Object.entries(this.company()).some(([k, v]) => k !== 'phone' && (k !== 'taxId' || this.sellerType() === 'BUSINESS_PL') && v.trim()));

  protected setSellerType(type: SellerType): void {
    this.sellerType.set(type);
    this.errors.set({});
  }

  constructor() {
    const destroyRef = inject(DestroyRef);
    toObservable(this.slug).pipe(
      tap(() => this.availability.set(null)),
      debounceTime(350),
      distinctUntilChanged(),
      filter((slug) => SLUG_PATTERN.test(slug)),
      tap(() => this.checking.set(true)),
      switchMap((slug) => this.api.slugAvailability(slug).pipe(catchError(() => of(null)))),
      takeUntilDestroyed(destroyRef),
    ).subscribe((result) => {
      this.checking.set(false);
      this.availability.set(result);
    });
    // Focus the main field of each step.
    effect(() => {
      this.index();
      const el = this.firstInput();
      queueMicrotask(() => {
        const field = el?.nativeElement ?? document.querySelector<HTMLElement>('sv-create-store-page form h1');
        field?.focus({ preventScroll: true });
      });
    });
  }

  protected clearErrors(...keys: string[]): void {
    if (keys.some((k) => this.errors()[k])) this.errors.update((e) => ({ ...e, ...Object.fromEntries(keys.map((k) => [k, ''])) }));
  }

  protected setSlug(value: string): void {
    this.slugEdited = true;
    this.slug.set(value.toLowerCase());
    this.clearErrors('slug');
  }

  protected setName(value: string): void {
    this.name.set(value);
    this.clearErrors('name', 'slug');
    if (!this.slugEdited) this.slug.set(slugify(value).slice(0, 40).replace(/-+$/, ''));
  }

  protected patch(key: keyof ReturnType<typeof this.company>, value: string): void {
    this.company.update((c) => ({ ...c, [key]: value }));
    this.clearErrors(key, 'company');
  }

  /** Formats "31001" as "31-001" while typing. */
  protected setPostal(el: HTMLInputElement): void {
    const digits = el.value.replace(/\D/g, '').slice(0, 5);
    const value = digits.length > 2 ? `${digits.slice(0, 2)}-${digits.slice(2)}` : digits;
    el.value = value;
    this.patch('postalCode', value);
  }

  protected go(delta: number): void {
    this.error.set(null);
    this.errors.set({});
    window.scrollTo(0, 0);
    this.index.update((i) => Math.min(STEPS.length - 1, Math.max(0, i + delta)));
  }

  protected skipCompany(): void {
    this.company.set({ legalCompanyName: '', taxId: '', phone: '', addressLine1: '', postalCode: '', city: '' });
    this.errors.set({});
    this.go(1);
  }

  protected next(): void {
    const errs = this.validate(this.step());
    this.errors.set(errs);
    if (Object.values(errs).some(Boolean)) {
      const field = Object.keys(errs)[0];
      const id: Record<string, string> = { taxId: 'nip', postalCode: 'postal', company: 'legal' };
      document.getElementById(id[field] ?? field)?.focus();
      return;
    }
    if (this.step() === 'orders') void this.create();
    else this.go(1);
  }

  private validate(step: Step): Record<string, string> {
    const e: Record<string, string> = {};
    if (step === 'name') {
      const n = this.name().trim();
      if (n.length < 2) e['name'] = 'Podaj nazwę sklepu (co najmniej 2 znaki).';
      if (!SLUG_PATTERN.test(this.slug())) e['slug'] = SLUG_REASONS['INVALID'];
      else if (this.availability() && !this.availability()!.available && this.availability()!.slug === this.slug()) {
        e['slug'] = SLUG_REASONS[this.availability()!.reason ?? 'INVALID'];
      }
    } else if (step === 'company' && this.companyFilled()) {
      const c = this.company();
      const business = this.sellerType() === 'BUSINESS_PL';
      if (business && c.taxId.trim() && !isValidNip(c.taxId)) e['taxId'] = 'Nieprawidłowy NIP — sprawdź cyfry.';
      if (c.postalCode.trim() && !POSTAL.test(c.postalCode.trim())) e['postalCode'] = 'Kod pocztowy w formacie 00-000.';
      if (c.phone.trim() && !/^\+?[0-9 ()-]{6,30}$/.test(c.phone.trim())) e['phone'] = 'Nieprawidłowy numer telefonu.';
      const missing = !c.legalCompanyName.trim() || (business && !c.taxId.trim()) || !c.addressLine1.trim() || !c.postalCode.trim() || !c.city.trim();
      if (missing && !Object.keys(e).length) e['company'] = 'Uzupełnij wszystkie pola (telefon jest opcjonalny) albo kliknij „Uzupełnię później”.';
    } else if (step === 'orders') {
      if (!EMAIL.test(this.orderEmail().trim())) e['orderEmail'] = 'Podaj prawidłowy adres e-mail.';
    }
    return e;
  }

  private async create(): Promise<void> {
    if (this.creating()) return;
    this.creating.set(true);
    this.error.set(null);
    const steps = ['Zakładamy sklep i adres', 'Zapisujemy dane firmy', 'Przygotowujemy panel'];
    const theme = this.selected();
    if (theme) steps.splice(2, 0, 'Ustawiamy szablon ' + theme.name);
    this.progress.set(steps.map((label) => ({ label, done: false })));
    const done = (i: number) => this.progress.update((p) => p.map((x, j) => (j <= i ? { ...x, done: true } : x)));
    let tenantId: string;
    try {
      tenantId = (await firstValueFrom(this.api.create(this.name().trim(), this.slug(), this.industries()))).tenantId;
      done(0);
    } catch (e) {
      const err = ApiError.from(e);
      this.creating.set(false);
      if (err.code === 'SLUG_TAKEN') {
        this.availability.set({ slug: this.slug(), available: false, reason: 'TAKEN' });
        this.index.set(0);
      } else {
        this.error.set(err.message);
      }
      return;
    }
    // The store exists now; settings are best-effort — any problem is fixed later in Settings, not by re-creating.
    try {
      const current = await firstValueFrom(this.tenantApi.settings(tenantId));
      const c = this.company();
      const blank = (s: string) => (s.trim() ? s.trim() : null);
      const type = this.sellerType();
      // A foreign business picks its country and VAT number in Settings; here only the order settings are saved
      const foreign = type === 'BUSINESS_FOREIGN';
      await firstValueFrom(this.tenantApi.updateSettings(tenantId, {
        ...current, ...(foreign ? {} : { sellerType: type }),
        legalCompanyName: blank(c.legalCompanyName), taxId: type === 'BUSINESS_PL' ? blank(c.taxId) : null, addressLine1: blank(c.addressLine1),
        postalCode: blank(c.postalCode), city: blank(c.city), phone: blank(c.phone), countryCode: 'PL',
        orderEmail: blank(this.orderEmail()), pricesIncludeTax: this.pricesIncludeTax(),
      }));
    } catch (e) {
      this.toast.error(`Sklep utworzony, ale nie zapisaliśmy danych firmy: ${ApiError.from(e).message} Uzupełnij je w Ustawieniach.`);
    }
    done(1);
    if (theme) {
      try {
        const { presets, state } = await firstValueFrom(this.storefront.theme(tenantId));
        const preset = presets.find(p => p.code.toLowerCase() === theme.code);
        if (!preset || state.version >= 0) throw new Error('Theme unavailable');
        await firstValueFrom(this.storefront.saveTheme(tenantId, preset.code, state.version));
      } catch {
        this.toast.error('Sklep jest gotowy. Nie udało się ustawić szablonu. Wybierz go w sekcji Wygląd sklepu.');
      }
      done(2);
    }
    done(steps.length - 1);
    await this.router.navigate(['/sklep', tenantId], { state: { openSetup: true } });
  }
}
