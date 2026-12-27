import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ContentApi } from '@shopivo/api-client';
import { IconName, icons, rxResource } from '@shopivo/shared-ui';
import { StoreContext } from '../store/store-context';

interface Module { name: string; path: string; icon: IconName; route: string; on: boolean | null; summary: string }

/**
 * The store's built-in pages (Kontakt, FAQ, Blog): they have their own editors, so the page list does not offer them as
 * templates. Each card says whether the page is on and what it shows, and leads to its editor.
 */
@Component({
  selector: 'sv-store-modules',
  imports: [RouterLink, LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="mt-8" aria-labelledby="modules-heading">
      <h2 id="modules-heading" class="text-[15px] font-semibold text-ink">Strony wbudowane</h2>
      <p class="mt-0.5 text-[13px] text-ink-soft">Mają własne edytory i wygląd szablonu. Włączasz je i uzupełniasz w osobnych zakładkach.</p>
      <ul class="mt-3 grid gap-3 md:grid-cols-3">
        @for (m of modules(); track m.route) {
          <li>
            <a class="group flex h-full items-start gap-3 rounded-[14px] border border-line bg-card p-4 transition-colors hover:border-line-strong hover:bg-hover"
              [routerLink]="['/sklep', ctx.tenantId(), m.route]">
              <span class="flex size-9 shrink-0 items-center justify-center rounded-[10px]" [class]="m.on ? 'bg-primary-soft text-primary-strong' : 'bg-canvas text-ink-muted ring-1 ring-line'">
                <svg [lucideIcon]="icons[m.icon]" [size]="17" /></span>
              <span class="min-w-0 flex-1">
                <span class="flex items-center gap-2">
                  <span class="text-[13.5px] font-semibold text-ink">{{ m.name }}</span>
                  @if (m.on !== null) {
                    <span class="rounded-full px-2 py-0.5 text-[11px] font-medium" [class]="m.on ? 'bg-success-soft text-success-ink' : 'bg-chip text-ink-soft'">{{ m.on ? 'Włączona' : 'Wyłączona' }}</span>
                  }
                </span>
                <span class="mt-0.5 block text-[12.5px] text-ink-muted">{{ m.path }} · {{ m.summary }}</span>
              </span>
              <svg class="mt-1 shrink-0 text-ink-muted transition-transform group-hover:translate-x-0.5" [lucideIcon]="icons.chevronRight" [size]="16" />
            </a>
          </li>
        }
      </ul>
    </section>
  `,
})
export class StoreModulesComponent {
  protected readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  protected readonly icons = icons;

  private readonly contact = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.contactSettings(params) });
  private readonly faqSettings = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faqSettings(params) });
  private readonly faq = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.faq(params) });
  private readonly blog = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.blogSettings(params) });
  private readonly posts = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.counts(params, 'POST') });

  protected readonly modules = computed<Module[]>(() => {
    const c = this.contact.value();
    const emails = c?.channels.filter((x) => x.type === 'EMAIL').length ?? 0;
    const phones = c?.channels.filter((x) => x.type === 'PHONE').length ?? 0;
    const visible = (this.faq.value() ?? []).filter((q) => q.visible).length;
    const faqSet = this.faqSettings.value()?.enabled;
    const faqOn = faqSet === undefined || !this.faq.hasValue() ? undefined : faqSet && visible > 0;
    const live = this.posts.value();
    const blogSet = this.blog.value()?.enabled;
    const blogOn = blogSet === undefined || !live ? undefined : blogSet && live.published + live.scheduled > 0;
    return [
      { name: 'Kontakt', path: '/kontakt', icon: 'mail', route: 'kontakt', on: c ? c.channels.length > 0 || c.formEnabled : null,
        summary: !c ? '…' : [plural(emails, 'e-mail', 'e-maile', 'e-maili'), phones ? plural(phones, 'telefon', 'telefony', 'telefonów') : '',
          c.formEnabled ? 'formularz' : 'bez formularza'].filter(Boolean).join(', ') + (c.saved ? '' : ' · nie zapisano') },
      { name: 'FAQ', path: '/faq', icon: 'question', route: 'faq', on: faqOn ?? null,
        summary: faqOn === undefined ? '…' : visible ? plural(visible, 'pytanie', 'pytania', 'pytań') : 'brak pytań — dodaj pierwsze, aby włączyć' },
      { name: 'Blog', path: '/blog', icon: 'pen', route: 'blog', on: blogOn ?? null, summary: blogOn === undefined ? '…' : blogOn ? plural(live!.published, 'wpis', 'wpisy', 'wpisów')
          : live!.published + live!.scheduled === 0 ? 'brak wpisów — opublikuj pierwszy, aby włączyć' : 'linki do bloga są ukryte' },
    ];
  });
}

function plural(n: number, one: string, few: string, many: string): string {
  return `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;
}
