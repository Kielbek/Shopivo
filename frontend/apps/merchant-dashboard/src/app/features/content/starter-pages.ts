import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, TenantApi } from '@shopivo/api-client';
import { StoreSettings } from '@shopivo/shared-models';
import { IconName, ToastService, icons } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';

interface Facts { store: string; company: string; email: string; phone: string; address: string }

interface Starter { slug: string; title: string; icon: IconName; hint: string; body: (f: Facts) => string }

const line = (label: string, value: string) => (value ? `- ${label}: ${value}\n` : '');

/** Starter pages most stores need. Bodies use the store's own data where it exists; the merchant edits the rest. */
export const STARTERS: Starter[] = [
  {
    slug: 'o-nas', title: 'O nas', icon: 'users', hint: 'historia i wartości marki',
    body: (f) => `${f.store} to sklep internetowy prowadzony przez ${f.company || 'nasz zespół'}. ` +
      `Starannie wybieramy produkty, które sami chcielibyśmy kupić, i dbamy o to, żeby zakupy u nas były proste i bezpieczne.\n\n` +
      `## Nasza historia\n\n[Uzupełnij: kiedy i dlaczego powstał sklep, kto za nim stoi i co Was wyróżnia.]\n\n` +
      `## Co oferujemy\n\n[Uzupełnij: jakie produkty znajdą u Was klienci i skąd pochodzą — własna produkcja, rękodzieło, sprawdzeni dostawcy.]\n\n` +
      `## Nasze zobowiązania\n\n` +
      `- **Rzetelna obsługa** — odpowiadamy na pytania przed zakupem i po nim.\n` +
      `- **Bezpieczne zakupy** — płatności obsługują zaufani operatorzy, a dane klientów chronimy zgodnie z RODO.\n` +
      `- **Prawo do zwrotu** — jako konsument możesz odstąpić od umowy w ciągu 14 dni bez podania przyczyny.\n`,
  },
  {
    slug: 'kontakt', title: 'Kontakt', icon: 'mail', hint: 'dane kontaktowe i godziny',
    body: (f) => `Masz pytanie o produkt, zamówienie lub zwrot? Skontaktuj się z nami — odpowiadamy w dni robocze.\n\n` +
      `## Dane kontaktowe\n\n` +
      (line('E-mail', f.email) + line('Telefon', f.phone) + line('Adres', f.address) || '[Uzupełnij: e-mail i telefon do obsługi klienta.]\n') +
      `\n## Godziny obsługi\n\nPoniedziałek–piątek: [uzupełnij godziny]. Wiadomości wysłane w weekend lub święta obsługujemy w najbliższy dzień roboczy.\n\n` +
      `## Zamówienia i zwroty\n\nPisząc w sprawie zamówienia, podaj jego numer — dzięki temu odpowiemy szybciej. Zasady zwrotów i reklamacji opisuje regulamin sklepu.\n` +
      (f.company ? `\n## Dane firmy\n\n${f.company}${f.address ? ', ' + f.address : ''}\n` : ''),
  },
  {
    slug: 'faq', title: 'Najczęstsze pytania', icon: 'help', hint: 'dostawa, płatności, zwroty',
    body: (f) => `## Zamówienia i dostawa\n\n` +
      `### Kiedy otrzymam przesyłkę?\n\nCzas wysyłki podajemy przy każdym produkcie i w podsumowaniu zamówienia. Gdy nadamy paczkę, wyślemy e-mail z numerem przesyłki.\n\n` +
      `### Jakie są koszty dostawy?\n\nDostępne sposoby dostawy i ich ceny zobaczysz w koszyku, zanim złożysz zamówienie.\n\n` +
      `## Płatności\n\n### Jak mogę zapłacić?\n\nDostępne metody płatności wyświetlamy w ostatnim kroku zamówienia. Płatności online obsługuje zewnętrzny operator — nie przechowujemy danych Twojej karty.\n\n` +
      `## Zwroty i reklamacje\n\n### Czy mogę zwrócić towar?\n\nTak. Jako konsument masz 14 dni od otrzymania przesyłki na odstąpienie od umowy bez podania przyczyny. Szczegóły i adres do zwrotów znajdziesz w regulaminie.\n\n` +
      `### Jak złożyć reklamację?\n\nOpisz problem i podaj numer zamówienia${f.email ? ` w wiadomości na ${f.email}` : ' — dane kontaktowe znajdziesz na stronie Kontakt'}. Odpowiemy w ciągu 14 dni.\n\n` +
      `## Kontakt\n\n### Nie ma tu odpowiedzi na Twoje pytanie?\n\n${f.email ? `Napisz na ${f.email}` : 'Skorzystaj ze strony Kontakt'}${f.phone ? ` lub zadzwoń: ${f.phone}` : ''}.\n`,
  },
];

/** Suggests the starter pages the store does not have yet; one click creates a draft and opens it in the editor. */
@Component({
  selector: 'sv-starter-pages',
  imports: [LucideDynamicIcon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (missing().length) {
      <div class="flex flex-wrap items-center gap-2 border-b border-line bg-[#fafafa] px-5 py-3">
        <span class="mr-1 text-[12.5px] text-ink-muted">Dodaj ze wzoru:</span>
        @for (s of missing(); track s.slug) {
          <button type="button" class="inline-flex h-7 items-center gap-1.5 rounded-full border border-line-strong bg-card px-3 text-[12.5px] font-medium text-ink transition-colors hover:border-[#9aa3b2] disabled:opacity-60"
            [disabled]="!!busy()" (click)="create(s)" [attr.aria-label]="'Dodaj stronę ' + s.title + ' — ' + s.hint" [title]="s.hint">
            <svg [lucideIcon]="busy() === s.slug ? icons.refresh : icons.plus" [size]="13" [class.animate-spin]="busy() === s.slug" />{{ s.title }}
          </button>
        }
      </div>
    }
  `,
})
export class StarterPagesComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly tenant = inject(TenantApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly busy = signal<string | null>(null);

  private readonly pages = rxResource({ params: () => this.ctx.tenantId(), stream: ({ params }) => this.api.list(params, 'PAGE', '', 0) });
  protected readonly missing = computed(() => {
    if (!this.pages.hasValue()) return [];
    const slugs = new Set(this.pages.value().items.map((p) => p.slug));
    return STARTERS.filter((s) => !slugs.has(s.slug));
  });

  protected async create(s: Starter): Promise<void> {
    this.busy.set(s.slug);
    const t = this.ctx.tenantId();
    try {
      const settings: StoreSettings | null = await firstValueFrom(this.tenant.settings(t)).catch(() => null);
      const facts: Facts = {
        store: this.ctx.store()?.name ?? 'Nasz sklep',
        company: settings?.legalCompanyName?.trim() ?? '',
        email: settings?.orderEmail?.trim() ?? '',
        phone: settings?.phone?.trim() ?? '',
        address: [settings?.addressLine1, settings?.addressLine2, [settings?.postalCode, settings?.city].filter(Boolean).join(' ')]
          .map((x) => x?.trim()).filter(Boolean).join(', '),
      };
      const entry = await firstValueFrom(this.api.create(t, {
        kind: 'PAGE', title: s.title, slug: s.slug, excerpt: null, body: s.body(facts), status: 'DRAFT', showInFooter: true,
        seoTitle: null, seoDescription: null, version: 0,
      }));
      this.toast.success(`Dodano szkic strony „${s.title}”. Dopasuj treść i opublikuj.`);
      void this.router.navigate(['/sklep', t, 'tresci', entry.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
      this.pages.reload();
    } finally {
      this.busy.set(null);
    }
  }
}
