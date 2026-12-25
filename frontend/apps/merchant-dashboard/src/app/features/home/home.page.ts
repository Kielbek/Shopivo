import { rxResource } from '@shopivo/shared-ui';
import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, ViewEncapsulation, afterNextRender, computed, effect, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { DomSanitizer, Meta, Title } from '@angular/platform-browser';
import { ActivatedRoute, Router } from '@angular/router';
import { SessionStore } from '@shopivo/api-client';
import {
  Article, ArticleSummary, CONTACT_TEXT, LANDING_DESCRIPTION, LANDING_TITLE, LandingPage, PAGE_META, PlansResponse, TEMPLATES, articleBody,
  audiences, articleMissingBody, isLegalPage, legalBody, PlatformOperator, blogBody, contactBody, contactMessage, startContact, faqBody, filterBlog, landingBody, pricingBody, startFaq, startMotion, startTemplates, templatesBody, trackReading,
} from '@shopivo/landing';
import { catchError, firstValueFrom, map, of } from 'rxjs';

const TURNSTILE = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';

interface Turnstile {
  render(el: HTMLElement, o: Record<string, unknown>): string;
  reset(id: string): void;
}

/**
 * Sklepo's website in the panel: "/" for visitors who are not signed in (signed-in merchants go straight to their
 * store), "/cennik" and "/kontakt" for everybody. The same pages the storefront serves on the platform's main domain
 * (@shopivo/landing), in a shadow root so their styles and the panel's never mix. Plans and prices come from the public
 * plan catalogue; the contact form sends to POST /api/v1/contact.
 */
@Component({
  selector: 'sv-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.ShadowDom,
  styleUrls: ['../../../../../../libs/landing/src/landing.css', '../../../../../../libs/landing/src/landing-nav.css', '../../../../../../libs/landing/src/landing-sections.css'],
  host: { '(click)': 'onClick($event)', '(input)': 'onInput($event)' },
  template: `@if (!plans.isLoading() && !contact.isLoading() && !articles.isLoading() && !article.isLoading() && !platform.isLoading() && !operator.isLoading()) {<div [innerHTML]="html()"></div>}`,
})
export class HomePage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly sanitizer = inject(DomSanitizer);
  private readonly session = inject(SessionStore);
  private readonly injector = inject(Injector);

  protected readonly page: LandingPage = this.route.snapshot.data['page'] ?? 'home';
  private readonly query = toSignal(this.route.queryParamMap, { initialValue: this.route.snapshot.queryParamMap });
  private readonly slug = toSignal(this.route.paramMap.pipe(map((p) => p.get('slug'))), { initialValue: this.route.snapshot.paramMap.get('slug') });
  private captcha: { token: string | null; widget: string | null } = { token: null, widget: null };
  private stopReading: () => void = () => undefined;
  private stopMotion: () => void = () => undefined;
  private stopFaq: () => void = () => undefined;
  private stopTemplates: () => void = () => undefined;
  private stopContact: () => void = () => undefined;

  protected readonly plans = rxResource({
    stream: () => this.http.get<PlansResponse>('/api/v1/plans').pipe(catchError(() => of(null))),
  });
  /** Who runs the platform, for the legal documents (missing values are marked on the page). */
  protected readonly operator = rxResource({
    stream: () => !isLegalPage(this.page) ? of(null)
      : this.http.get<PlatformOperator>('/api/v1/legal/operator').pipe(catchError(() => of(null))),
  });
  protected readonly contact = rxResource({
    stream: () => this.page !== 'kontakt' ? of(null)
      : this.http.get<{ captchaSiteKey: string | null }>('/api/v1/contact').pipe(catchError(() => of(null))),
  });

  /** Template demos run on demo.<platform domain> of the storefront (public platform config). */
  protected readonly platform = rxResource({
    stream: () => this.http.get<{ platformDomain: string; storefrontUrlTemplate: string }>('/api/v1/stores/config').pipe(catchError(() => of(null))),
  });

  protected readonly articles = rxResource({
    stream: () => this.page !== 'blog' && this.page !== 'artykul' ? of(null)
      : this.http.get<ArticleSummary[]>('/api/v1/blog').pipe(catchError(() => of(null))),
  });
  /** null: no published article at this address. */
  protected readonly article = rxResource({
    params: () => (this.page === 'artykul' ? this.slug() : null),
    stream: ({ params }) => !params ? of(null)
      : this.http.get<Article>(`/api/v1/blog/${encodeURIComponent(params)}`).pipe(catchError(() => of(null))),
  });

  private readonly demoUrl = computed(() => {
    const c = this.platform.value();
    return c?.platformDomain && c.storefrontUrlTemplate.includes('{host}') ? c.storefrontUrlTemplate.replace('{host}', `demo.${c.platformDomain}`) : null;
  });

  /** Our own markup (API data is escaped by the page functions), so it is trusted as is. */
  protected readonly html = computed(() => {
    const d = { plans: this.plans.value() ?? null, templates: TEMPLATES, panelUrl: '', signedIn: this.session.isAuthenticated() };
    const q = this.query();
    const a = this.article.value();
    const body = this.page === 'cennik' ? pricingBody(d)
      : this.page === 'kontakt' ? contactBody({ ...d, topic: q.get('temat'), captchaSiteKey: this.contact.value()?.captchaSiteKey ?? null })
        : this.page === 'szablony' ? templatesBody({ ...d, filter: q.get('branza'), demoUrl: this.demoUrl() })
          : this.page === 'faq' ? faqBody(d)
          : isLegalPage(this.page) ? legalBody({ ...d, operator: this.operator.value() ?? null }, this.page)
          : this.page === 'blog' ? blogBody({ ...d, articles: this.articles.value() ?? null, category: q.get('kategoria'), page: q.get('strona') })
            : this.page === 'artykul' ? (a ? articleBody({ ...d, article: a, others: this.articles.value() ?? [] }) : articleMissingBody(d))
              : landingBody(d);
    // Guides and audience pages run on the public storefront.
    const config = this.platform.value();
    if (config?.platformDomain && config.storefrontUrlTemplate.includes('{host}')) {
      const url = new URL(config.storefrontUrlTemplate.replace('{host}', config.platformDomain), location.origin);
      if (url.protocol === 'https:' || url.protocol === 'http:') {
        const publicBody = body.replace(/href="(\/[^"]*)"/g, (link, path: string) => {
          const external = /^\/(pomoc|integracje|funkcje)(?:[/?#]|$)/.test(path) || audiences.some(a => a.path === path);
          return external ? `href="${url.origin}${path}"` : link;
        });
        return this.sanitizer.bypassSecurityTrustHtml(publicBody);
      }
    }
    return this.sanitizer.bypassSecurityTrustHtml(body);
  });

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    void this.session.ensureLoaded();
    inject(DestroyRef).onDestroy(() => { this.stopReading(); this.stopMotion(); this.stopFaq(); this.stopTemplates(); this.stopContact(); });
    effect(() => {
      this.html();
      const a = this.article.value();
      const m = this.page === 'home' ? { title: LANDING_TITLE, description: LANDING_DESCRIPTION }
        : this.page === 'artykul' ? { title: a ? `${a.seoTitle || a.title} | Sklepo` : 'Nie znaleziono artykułu | Sklepo', description: a?.seoDescription || a?.excerpt || '' }
          : PAGE_META[this.page];
      title.setTitle(m.title);
      meta.updateTag({ name: 'description', content: m.description });
      // After the page is in the shadow root: scroll to the section the address names, start the captcha widget
      afterNextRender(() => {
        const fragment = this.route.snapshot.fragment;
        if (fragment) this.scrollTo(fragment, 'auto');
        this.setupForm();
        // Article: reading progress bars and the table of contents following the section being read
        this.stopReading();
        this.stopReading = this.root ? trackReading(this.root) : () => undefined;
        // Black pages: drifting hero photos, stacked steps, monthly/yearly prices
        this.stopMotion();
        this.stopMotion = this.root ? startMotion(this.root) : () => undefined;
        this.stopFaq();
        this.stopFaq = this.root ? startFaq(this.root) : () => undefined;
        this.stopTemplates();
        this.stopTemplates = this.root ? startTemplates(this.root) : () => undefined;
      }, { injector: this.injector });
    });
  }

  private get root(): ShadowRoot | null {
    return this.host.nativeElement.shadowRoot as ShadowRoot | null;
  }

  private scrollTo(id: string, behavior: ScrollBehavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'): void {
    const target = id === 'main' ? this.root?.querySelector('main') : this.root?.getElementById(id);
    if (target instanceof HTMLDetailsElement) target.open = true;
    target?.scrollIntoView({ behavior, block: 'start' });
  }

  /** Links inside the shadow root: "#…" scrolls to its section, "/…" pages of the panel open through the router. */
  protected onClick(e: MouseEvent): void {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const path = e.composedPath() as Element[];
    const copy = path.find((el) => el instanceof HTMLButtonElement && el.hasAttribute('data-copy-link')) as HTMLButtonElement | undefined;
    if (copy) {
      void navigator.clipboard?.writeText(location.href.split('#')[0]).then(() => {
        copy.textContent = 'Skopiowano';
        setTimeout(() => (copy.innerHTML = 'Kopiuj link <span aria-hidden="true">↗</span>'), 2000);
      });
      return;
    }
    const a = path.find((el) => el instanceof HTMLAnchorElement) as HTMLAnchorElement | undefined;
    const href = a?.getAttribute('href');
    if (!a || !href) return;
    // a link in the header: close the drawer and its sections, and let the card under "O nas"/"Produkty" fold away
    a.closest('.hdr')?.querySelectorAll('details[open]').forEach((d) => d.removeAttribute('open'));
    a.closest('details')?.removeAttribute('open');
    const drop = a.closest('.navdrop');
    if (drop) {
      drop.classList.add('shut');
      drop.addEventListener('pointerleave', () => drop.classList.remove('shut'), { once: true });
    }
    a.blur();
    const form = this.root?.querySelector<HTMLFormElement>('form[data-contact]');
    if (a.dataset['topic'] && form) {
      // "Zapytaj o ofertę" and the like: pick the topic, stay on the page
      e.preventDefault();
      (form.elements.namedItem('topic') as HTMLSelectElement).value = a.dataset['topic'];
      history.replaceState(history.state, '', `/kontakt?temat=${a.dataset['topic']}#formularz`);
      this.scrollTo('formularz');
      (form.elements.namedItem('name') as HTMLInputElement).focus({ preventScroll: true });
    } else if (href.startsWith('#')) {
      e.preventDefault();
      this.scrollTo(href.slice(1));
    } else if (href === '/' && this.page === 'home') {
      e.preventDefault();
      scrollTo({ top: 0, behavior: 'smooth' });
    } else if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      const tree = this.router.parseUrl(href);
      if (this.router.serializeUrl(tree).split('#')[0] === this.router.url.split('#')[0] && tree.fragment) {
        this.scrollTo(tree.fragment);
      } else {
        void this.router.navigateByUrl(tree).then((done) => done && !tree.fragment && scrollTo({ top: 0 }));
      }
    }
  }

  /** The blog's search: hides the listed articles that do not match (the help centre's search runs in startFaq). */
  protected onInput(e: Event): void {
    const input = e.composedPath()[0] as HTMLInputElement;
    if (input?.hasAttribute?.('data-blog-search') && this.root) filterBlog(this.root, input.value);
  }

  // ------------------------------------------------------------------------------------------- contact form

  /** submit does not leave the shadow root, so the form gets its own listener. */
  private setupForm(): void {
    const form = this.root?.querySelector<HTMLFormElement>('form[data-contact]');
    if (!form || form.dataset['ready']) return;
    form.dataset['ready'] = '1';
    form.addEventListener('submit', (e) => void this.onSubmit(e, form));
    this.stopContact();
    this.stopContact = this.root ? startContact(this.root) : () => undefined;
    this.setupCaptcha();
  }

  private setupCaptcha(): void {
    const box = this.root?.querySelector<HTMLElement>('[data-captcha]');
    if (!box || box.childElementCount) return;
    this.captcha = { token: null, widget: null };
    const w = window as unknown as { turnstile?: Turnstile };
    const render = () => {
      this.captcha.widget = w.turnstile!.render(box, { sitekey: box.dataset['captcha'], language: 'pl',
        callback: (t: string) => (this.captcha.token = t), 'expired-callback': () => (this.captcha.token = null) });
    };
    if (w.turnstile) return render();
    const s = document.createElement('script');
    s.src = TURNSTILE;
    s.async = true;
    s.onload = render;
    s.onerror = () => (box.textContent = 'Nie udało się wczytać zabezpieczenia formularza. Odśwież stronę.');
    document.head.appendChild(s);
  }

  private async onSubmit(e: Event, form: HTMLFormElement): Promise<void> {
    e.preventDefault();
    const field = (n: string) => form.elements.namedItem(n) as HTMLInputElement;
    const status = form.querySelector<HTMLElement>('.status')!;
    const button = form.querySelector<HTMLButtonElement>('button[type=submit]')!;
    const say = (text: string, kind = '') => {
      status.textContent = text;
      status.className = `status v-ct-status ${kind}`.trim();
    };
    let ok = true;
    for (const el of [field('name'), field('email'), field('message')]) {
      const valid = el.value.trim() !== '' && el.checkValidity() && (el.name !== 'message' || el.value.trim().length >= 10);
      el.setAttribute('aria-invalid', String(!valid));
      ok &&= valid;
    }
    if (!ok) return say(CONTACT_TEXT.invalid, 'err');
    const consent = form.elements.namedItem('acknowledge') as HTMLInputElement | null;
    if (consent && !consent.checked) return say(CONTACT_TEXT.consent, 'err');
    const hasCaptcha = !!form.querySelector('[data-captcha]');
    if (hasCaptcha && !this.captcha.token) return say(CONTACT_TEXT.captcha, 'err');
    button.disabled = true;
    say(CONTACT_TEXT.sending);
    try {
      await firstValueFrom(this.http.post('/api/v1/contact',
        { name: field('name').value, email: field('email').value, topic: field('topic').value, message: contactMessage(field('message').value, field('company')?.value ?? '', field('shop')?.value ?? ''), website: field('website').value },
        { headers: { 'X-Requested-With': 'shopivo', ...(this.captcha.token ? { 'X-Captcha-Token': this.captcha.token } : {}) } }));
      form.reset();
      say(CONTACT_TEXT.sent, 'ok');
    } catch (err) {
      const r = err as { status?: number; error?: { detail?: string } };
      say(r.status === 429 ? CONTACT_TEXT.limited : r.error?.detail || CONTACT_TEXT.failed, 'err');
    } finally {
      button.disabled = false;
      const w = window as unknown as { turnstile?: Turnstile };
      if (this.captcha.widget !== null && w.turnstile) {
        this.captcha.token = null;
        w.turnstile.reset(this.captcha.widget);
      }
    }
  }
}
