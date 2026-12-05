import { HttpClient } from '@angular/common/http';
import { ChangeDetectionStrategy, Component, ElementRef, ViewEncapsulation, computed, effect, inject } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { DomSanitizer, Meta, Title } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { LANDING_DESCRIPTION, LANDING_TITLE, PlansResponse, TEMPLATES, landingBody } from '@shopivo/landing';
import { catchError, of } from 'rxjs';

/**
 * Sklepo's home page at the panel's "/" for visitors who are not signed in (signed-in merchants go straight to their
 * store). The same page the storefront serves on the platform's main domain (@shopivo/landing), in a shadow root so
 * its styles and the panel's never mix. Plans and prices come from the public plan catalogue.
 */
@Component({
  selector: 'sv-home-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.ShadowDom,
  styleUrl: '../../../../../../libs/landing/src/landing.css',
  host: { '(click)': 'onClick($event)' },
  template: `@if (!plans.isLoading()) {<div [innerHTML]="html()"></div>}`,
})
export class HomePage {
  private readonly http = inject(HttpClient);
  private readonly router = inject(Router);
  private readonly host = inject(ElementRef<HTMLElement>);
  private readonly sanitizer = inject(DomSanitizer);

  protected readonly plans = rxResource({
    stream: () => this.http.get<PlansResponse>('/api/v1/plans').pipe(catchError(() => of(null))),
  });

  /** Our own markup (plan data is escaped by landingBody), so it is trusted as is. */
  protected readonly html = computed(() =>
    this.sanitizer.bypassSecurityTrustHtml(landingBody({ plans: this.plans.value() ?? null, templates: TEMPLATES, panelUrl: '' })));

  constructor() {
    const title = inject(Title);
    const meta = inject(Meta);
    effect(() => {
      this.plans.isLoading();
      title.setTitle(LANDING_TITLE);
      meta.updateTag({ name: 'description', content: LANDING_DESCRIPTION });
    });
  }

  /** Links inside the shadow root: "#…" scrolls to its section, "/…" pages of the panel open through the router. */
  protected onClick(e: MouseEvent): void {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = (e.composedPath() as Element[]).find((el) => el instanceof HTMLAnchorElement) as HTMLAnchorElement | undefined;
    const href = a?.getAttribute('href');
    if (!a || !href) return;
    a.closest('details')?.removeAttribute('open');
    const root = this.host.nativeElement.shadowRoot as ShadowRoot | null;
    if (href.startsWith('#')) {
      e.preventDefault();
      const target = href === '#main' ? root?.querySelector('main') : root?.getElementById(href.slice(1));
      target?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'start' });
    } else if (href === '/') {
      e.preventDefault();
      scrollTo({ top: 0, behavior: 'smooth' });
    } else if (href.startsWith('/') && !href.startsWith('//')) {
      e.preventDefault();
      void this.router.navigateByUrl(href);
    }
  }
}
