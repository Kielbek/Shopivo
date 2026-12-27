import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { LucideDynamicIcon } from '@lucide/angular';
import { ApiError, ContentApi, TenantApi } from '@shopivo/api-client';
import { StoreSettings } from '@shopivo/shared-models';
import { AlertComponent, ButtonComponent, DialogComponent, IconName, ToastService, icons, rxResource } from '@shopivo/shared-ui';
import { firstValueFrom } from 'rxjs';
import { StoreContext } from '../store/store-context';
import { RichPreviewComponent } from './rich-preview';

interface Facts { store: string; company: string; email: string }

export interface PageTemplate {
  slug: string; title: string; group: string; icon: IconName; description: string;
  /** Pages with rules a customer may rely on: the gallery asks for a legal check before publishing. */
  legal?: boolean;
  body: (f: Facts) => string;
}

const F = (what: string) => `[Uzupełnij: ${what}]`;

/**
 * Page templates. They hold only general sentences that are true for every store on the platform (how checkout, payments
 * and reviews work here, consumer rights from Polish law) and mark everything else as a field to fill in — nothing about
 * the store is invented. Contact and FAQ are not here: they are modules of their own (Strony i blog → Kontakt / FAQ), and
 * the terms, privacy policy, returns and shipping pages are legal documents with their own templates.
 */
export const PAGE_TEMPLATES: PageTemplate[] = [
  {
    slug: 'o-nas', title: 'O nas', group: 'O sklepie', icon: 'users', description: 'Kim jesteście, skąd pomysł na sklep i co Was wyróżnia.',
    body: (f) => `${f.store} to sklep internetowy prowadzony przez ${f.company || F('nazwa firmy lub imię i nazwisko')}. ${F('jedno zdanie o tym, co sprzedajecie i dla kogo')}\n\n` +
      `## Jak to się zaczęło\n\n${F('kiedy i dlaczego powstał sklep, kto za nim stoi')}\n\n` +
      `## Co u nas znajdziesz\n\n${F('jakie produkty oferujecie i skąd pochodzą: własna produkcja, rękodzieło, sprawdzeni dostawcy')}\n\n` +
      `## Dlaczego warto u nas kupować\n\n- ${F('pierwsza rzecz, która Was wyróżnia')}\n- ${F('druga rzecz, która Was wyróżnia')}\n- ${F('trzecia rzecz, która Was wyróżnia')}\n\n` +
      `Masz pytanie? Napisz do nas — dane znajdziesz na stronie [Kontakt](/kontakt).`,
  },
  {
    slug: 'nasze-wartosci', title: 'Nasze wartości', group: 'O sklepie', icon: 'leaf', description: 'Jak wybieracie produkty, partnerów i opakowania.',
    body: () => `${F('dwa zdania o tym, co jest dla Was ważne w prowadzeniu sklepu')}\n\n` +
      `## Produkty\n\n${F('jak wybieracie produkty i dostawców, czym się kierujecie')}\n\n` +
      `## Opakowania i wysyłka\n\n${F('w czym pakujecie zamówienia; podajcie tylko to, co faktycznie robicie')}\n\n` +
      `## Ludzie\n\n${F('kto pracuje w sklepie, z kim współpracujecie')}\n\n` +
      `Każde hasło w rodzaju „ekologiczny” czy „naturalny” musi dać się potwierdzić. Jeśli nie macie certyfikatu lub dowodu, opiszcie po prostu, co robicie.`,
  },
  {
    slug: 'jak-kupowac', title: 'Jak złożyć zamówienie', group: 'Zakupy i obsługa', icon: 'cart', description: 'Krok po kroku: od koszyka do potwierdzenia e-mailem.',
    body: () => `Zakupy w naszym sklepie zajmują kilka minut. Oto jak to wygląda.\n\n` +
      `## 1. Wybierz produkty\n\nNa stronie produktu wybierz wariant (np. rozmiar lub kolor) i kliknij „Dodaj do koszyka”. Zawartość koszyka możesz zmienić w każdej chwili.\n\n` +
      `## 2. Podaj dane do wysyłki\n\nW koszyku przejdź do zamówienia i wpisz dane odbiorcy. Jeśli masz konto, zaloguj się — podpowiemy zapisany adres, a zamówienie trafi do historii w Twoim koncie.\n\n` +
      `## 3. Wybierz dostawę i płatność\n\nDostępne sposoby dostawy i płatności oraz ich koszty widzisz przed złożeniem zamówienia. Cena, którą zobaczysz w podsumowaniu, jest ceną końcową.\n\n` +
      `## 4. Potwierdź zamówienie\n\nPo złożeniu zamówienia wyślemy e-mail z jego numerem i podsumowaniem. Gdy nadamy paczkę, dostaniesz kolejną wiadomość.\n\n` +
      `## Potrzebujesz pomocy?\n\n${F('jak klient może się z Wami skontaktować w sprawie zamówienia, np. e-mail lub telefon i godziny')} Wszystkie dane są też na stronie [Kontakt](/kontakt).`,
  },
  {
    slug: 'odbior-osobisty', title: 'Odbiór osobisty', group: 'Zakupy i obsługa', icon: 'store', description: 'Adres punktu, godziny i zasady odbioru.',
    body: () => `Zamówienie możesz odebrać osobiście — wybierz „Odbiór osobisty” jako sposób dostawy.\n\n` +
      `## Gdzie\n\n${F('adres punktu odbioru, jak trafić, parking')}\n\n` +
      `## Kiedy\n\n${F('dni i godziny otwarcia punktu')}\n\n` +
      `## Jak odebrać zamówienie\n\nPoczekaj na e-mail z informacją, że zamówienie czeka na odbiór. Przy odbiorze podaj numer zamówienia. ${F('ile dni czekacie na odbiór i co się dzieje później')}`,
  },
  {
    slug: 'bezpieczne-zakupy', title: 'Bezpieczne zakupy', group: 'Zakupy i obsługa', icon: 'lock', description: 'Szyfrowanie, płatności, dane osobowe i prawa konsumenta.',
    body: (f) => `Dbamy o to, żeby zakupy w ${f.store} były bezpieczne — od płatności po ochronę Twoich danych.\n\n` +
      `## Szyfrowane połączenie\n\nCała strona działa przez szyfrowane połączenie (HTTPS). Dane, które wpisujesz w formularzach, nie są przesyłane otwartym tekstem.\n\n` +
      `## Płatności\n\nPłatności online obsługują zewnętrzni operatorzy płatności. Sklep nie widzi ani nie przechowuje numeru Twojej karty.\n\n` +
      `## Twoje dane\n\nDane osobowe przetwarzamy tylko w celach opisanych w [polityce prywatności](/strona/polityka-prywatnosci), zgodnie z RODO. Administratorem danych jest ${f.company || F('nazwa firmy')}.\n\n` +
      `## Twoje prawa jako konsumenta\n\n- Możesz odstąpić od umowy zawartej na odległość w ciągu 14 dni bez podania przyczyny.\n` +
      `- Sprzedawca odpowiada za zgodność towaru z umową — reklamację możesz złożyć, jeśli wada ujawni się w ciągu 2 lat od wydania towaru.\n\n` +
      `Szczegóły znajdziesz w [regulaminie](/strona/regulamin).`,
  },
  {
    slug: 'opinie', title: 'Zasady publikowania opinii', group: 'Zakupy i obsługa', icon: 'star', legal: true,
    description: 'Skąd pochodzą opinie o produktach — informacja wymagana przez przepisy.',
    body: () => `Opinie o produktach w naszym sklepie mogą wystawiać wyłącznie osoby, które kupiły dany produkt.\n\n` +
      `## Jak weryfikujemy opinie\n\n- Po zrealizowaniu zamówienia klient dostaje e-mail z jednorazowym linkiem do wystawienia opinii.\n` +
      `- Link pozwala ocenić tylko produkty z tego zamówienia.\n- Każda opinia przed publikacją jest sprawdzana przez sklep.\n\n` +
      `## Czego nie publikujemy\n\n${F('jakie opinie odrzucacie, np. wulgarne, niezwiązane z produktem, z danymi osobowymi — nie odrzucajcie opinii tylko dlatego, że są negatywne')}\n\n` +
      `## Odpowiedzi sklepu\n\nSklep może publicznie odpowiedzieć na opinię. Nie zamieszczamy opinii, za które ktokolwiek otrzymał wynagrodzenie, i nie zlecamy ich pisania.`,
  },
  {
    slug: 'dla-firm', title: 'Oferta dla firm', group: 'Zakupy i obsługa', icon: 'briefcase', description: 'Faktury VAT, zamówienia hurtowe i współpraca.',
    body: (f) => `Sprzedajemy również firmom.\n\n` +
      `## Faktura VAT\n\nPodczas składania zamówienia zaznacz, że chcesz fakturę, i podaj NIP firmy. ${F('kiedy i jak wysyłacie fakturę, np. e-mailem razem z wysyłką zamówienia')}\n\n` +
      `## Zamówienia hurtowe\n\n${F('od jakiej ilości liczycie zamówienie jako hurtowe i jak się z Wami umówić — jeśli nie sprzedajecie hurtowo, usuń tę część')}\n\n` +
      `## Kontakt dla firm\n\n${f.email ? `Napisz na ${f.email}` : F('adres e-mail dla klientów biznesowych')} lub skorzystaj ze strony [Kontakt](/kontakt).\n\n` +
      `Kupującym jako przedsiębiorca nie przysługują niektóre prawa konsumenta — szczegóły opisuje [regulamin](/strona/regulamin).`,
  },
  {
    slug: 'tabela-rozmiarow', title: 'Tabela rozmiarów', group: 'Produkty', icon: 'ruler', description: 'Jak się zmierzyć i jaki rozmiar wybrać.',
    body: () => `Nie wiesz, jaki rozmiar wybrać? Zmierz się i porównaj wymiary z tabelą poniżej.\n\n` +
      `## Jak się zmierzyć\n\n- **Klatka piersiowa** — w najszerszym miejscu, pod pachami.\n- **Talia** — w najwęższym miejscu, nad pępkiem.\n- **Biodra** — w najszerszym miejscu.\n\n` +
      `Mierz się w samej bieliźnie, centymetrem krawieckim przylegającym do ciała, ale nie ściśniętym.\n\n` +
      `## Rozmiary\n\n- **S** — ${F('wymiary dla rozmiaru S w cm')}\n- **M** — ${F('wymiary dla rozmiaru M w cm')}\n- **L** — ${F('wymiary dla rozmiaru L w cm')}\n- **XL** — ${F('wymiary dla rozmiaru XL w cm')}\n\n` +
      `${F('jak dopasowane są Wasze produkty: mniejsze, zgodne z rozmiarówką, luźniejsze')}`,
  },
  {
    slug: 'pielegnacja', title: 'Pielęgnacja produktów', group: 'Produkty', icon: 'sparkles', description: 'Jak dbać o produkty, żeby służyły dłużej.',
    body: () => `Dzięki właściwej pielęgnacji produkty posłużą Ci dłużej. Zawsze sprawdź też metkę lub instrukcję dołączoną do produktu.\n\n` +
      `## ${F('rodzaj produktu lub materiał, np. Bawełna')}\n\n- ${F('pranie lub czyszczenie')}\n- ${F('suszenie')}\n- ${F('przechowywanie')}\n\n` +
      `## ${F('kolejny rodzaj produktu lub materiał')}\n\n- ${F('wskazówka pielęgnacyjna')}\n\n` +
      `Uszkodzenie wynikające z pielęgnacji niezgodnej z instrukcją producenta może nie być podstawą reklamacji.`,
  },
  {
    slug: 'dostepnosc', title: 'Deklaracja dostępności', group: 'O sklepie', icon: 'eye', legal: true,
    description: 'Dla sklepów objętych Europejskim aktem o dostępności (od czerwca 2025).',
    body: (f) => `${f.company || F('nazwa firmy')} chce, aby sklep ${f.store} był dostępny dla wszystkich, także dla osób z niepełnosprawnościami.\n\n` +
      `## Jak dbamy o dostępność\n\n${F('co robicie, by sklep był dostępny: np. opisy zdjęć produktów, czytelne opisy, kontrast tekstu — podajcie tylko to, co sprawdziliście')}\n\n` +
      `## Znane ograniczenia\n\n${F('co nie jest jeszcze w pełni dostępne i kiedy planujecie to poprawić — jeśli nic, napiszcie to wprost')}\n\n` +
      `## Zgłoś problem\n\nJeśli coś w sklepie jest dla Ciebie niedostępne, napisz do nas${f.email ? ` na ${f.email}` : ` na ${F('adres e-mail')}`}. ${F('w jakim terminie odpowiadacie na zgłoszenia')}\n\n` +
      `Deklarację sporządzono ${F('data sporządzenia deklaracji')}.`,
  },
];

/** "Add page from template": a gallery of templates with a preview (fields to fill in highlighted); creates a draft and opens it. */
@Component({
  selector: 'sv-page-templates',
  imports: [LucideDynamicIcon, ButtonComponent, DialogComponent, AlertComponent, RichPreviewComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button sv-button variant="secondary" type="button" (click)="open()"><svg [lucideIcon]="icons.sparkles" />Dodaj ze wzoru</button>

    <sv-dialog heading="Wzory stron" [open]="opened()" [width]="980" (closed)="opened.set(false)">
      <div class="-mx-1 grid gap-4 md:grid-cols-[280px_minmax(0,1fr)]">
        <nav class="max-h-[60vh] overflow-y-auto pr-1" aria-label="Wzory stron">
          @for (g of groups; track g.name) {
            <p class="px-2 pb-1 pt-3 text-[11.5px] font-semibold uppercase tracking-wide text-ink-muted first:pt-0">{{ g.name }}</p>
            <ul class="grid gap-0.5">
              @for (t of g.items; track t.slug) {
                <li>
                  <button type="button" class="flex w-full items-start gap-3 rounded-[10px] px-2.5 py-2 text-left transition-colors"
                    [class]="picked().slug === t.slug ? 'bg-ink text-card' : 'hover:bg-hover'" [attr.aria-current]="picked().slug === t.slug" (click)="picked.set(t)">
                    <svg class="mt-0.5 shrink-0" [lucideIcon]="icons[t.icon]" [size]="16" />
                    <span class="min-w-0">
                      <span class="flex items-center gap-1.5 text-[13.5px] font-medium">{{ t.title }}
                        @if (has(t.slug)) {<span class="rounded-full px-1.5 text-[10.5px] font-medium" [class]="picked().slug === t.slug ? 'bg-white/20' : 'bg-canvas text-ink-muted ring-1 ring-line'">masz już</span>}
                      </span>
                      <span class="block text-[12px] leading-snug" [class]="picked().slug === t.slug ? 'text-white/75' : 'text-ink-muted'">{{ t.description }}</span>
                    </span>
                  </button>
                </li>
              }
            </ul>
          }
        </nav>
        <div class="min-w-0 rounded-[12px] border border-line">
          <div class="flex flex-wrap items-center justify-between gap-2 border-b border-line px-5 py-3">
            <div>
              <p class="text-[15px] font-semibold text-ink">{{ picked().title }}</p>
              <p class="text-[12px] text-ink-muted">/strona/{{ picked().slug }} · {{ fieldCount(fields()) }} do uzupełnienia</p>
            </div>
            <span class="inline-flex items-center gap-1.5 text-[12px] text-warning-ink"><mark class="rounded bg-warning-soft px-1.5 text-warning-ink">[Uzupełnij: …]</mark> = Twoje dane</span>
          </div>
          <div class="max-h-[46vh] overflow-y-auto px-5 py-4">
            <sv-rich-preview [source]="preview()" [fields]="true" />
          </div>
        </div>
      </div>
      @if (picked().legal) {
        <sv-alert tone="warning" class="mt-4">Ta strona opisuje zasady, na które klient może się powołać. Po uzupełnieniu daj ją do sprawdzenia prawnikowi.</sv-alert>
      } @else {
        <p class="mt-4 text-[12.5px] text-ink-muted">Wzór to punkt wyjścia: zawiera tylko zdania prawdziwe dla każdego sklepu w Sklepoo. Resztę uzupełnisz w edytorze — dopóki zostaną
          pola [Uzupełnij…], strona będzie szkicem.</p>
      }
      <ng-container dialog-actions>
        <button sv-button variant="secondary" type="button" (click)="opened.set(false)">Anuluj</button>
        <button sv-button type="button" [loading]="busy()" (click)="create(picked())">Utwórz szkic strony</button>
      </ng-container>
    </sv-dialog>
  `,
})
export class PageTemplatesComponent {
  private readonly ctx = inject(StoreContext);
  private readonly api = inject(ContentApi);
  private readonly tenant = inject(TenantApi);
  private readonly toast = inject(ToastService);
  private readonly router = inject(Router);
  protected readonly icons = icons;
  protected readonly busy = signal(false);
  protected readonly opened = signal(false);
  protected readonly picked = signal<PageTemplate>(PAGE_TEMPLATES[0]);
  protected readonly groups = [...new Set(PAGE_TEMPLATES.map((t) => t.group))].map((name) => ({ name, items: PAGE_TEMPLATES.filter((t) => t.group === name) }));

  private readonly pages = rxResource({ params: () => (this.opened() ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.api.list(params, 'PAGE', '', 0) });
  private readonly settings = rxResource({ params: () => (this.opened() ? this.ctx.tenantId() : undefined), stream: ({ params }) => this.tenant.settings(params) });
  private readonly slugs = computed(() => new Set(this.pages.hasValue() ? this.pages.value().items.map((p) => p.slug) : []));
  private readonly facts = computed<Facts>(() => {
    const s: StoreSettings | undefined = this.settings.hasValue() ? this.settings.value() : undefined;
    return { store: this.ctx.store()?.name ?? 'Nasz sklep', company: s?.legalCompanyName?.trim() ?? '', email: s?.orderEmail?.trim() ?? '' };
  });
  protected readonly preview = computed(() => this.picked().body(this.facts()));
  protected readonly fields = computed(() => (this.preview().match(/\[uzupełnij[^\]]*\]/gi) ?? []).length);

  protected open(): void {
    this.opened.set(true);
  }
  protected has(slug: string): boolean {
    return this.slugs().has(slug);
  }
  protected fieldCount(n: number): string {
    return n === 1 ? '1 pole' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? `${n} pola` : `${n} pól`;
  }

  protected async create(t: PageTemplate): Promise<void> {
    this.busy.set(true);
    const id = this.ctx.tenantId();
    try {
      const entry = await firstValueFrom(this.api.create(id, {
        // A second page from the same template gets its own address (the server adds a number)
        kind: 'PAGE', title: t.title, slug: this.has(t.slug) ? null : t.slug, excerpt: null, body: this.preview(), status: 'DRAFT', showInFooter: true,
        seoTitle: null, seoDescription: null, version: 0,
      }));
      this.opened.set(false);
      this.toast.success(`Utworzono szkic „${t.title}”. Uzupełnij zaznaczone pola i opublikuj.`);
      void this.router.navigate(['/sklep', id, 'tresci', entry.id]);
    } catch (e) {
      this.toast.error(ApiError.from(e).message);
    } finally {
      this.busy.set(false);
    }
  }
}
