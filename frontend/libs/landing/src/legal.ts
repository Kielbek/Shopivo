/**
 * The platform's own legal documents (Sklepoo as a service for merchants): terms of service, privacy policy, cookie policy
 * and the data processing agreement. The texts describe how the platform really works (sessions, billing, roles,
 * retention); who runs it comes only from configuration (GET /api/v1/legal/operator) — a missing value is shown as
 * "[uzupełnij: …]" and never made up. Bodies are the Markdown subset of the blog (headings become the table of contents).
 */

/** The company running the platform (configuration: shopivo.operator.*). */
export interface PlatformOperator {
  name: string | null;
  address: string | null;
  taxId: string | null;
  registry: string | null;
  email: string | null;
  /** Subprocessors: who hosts the platform and who delivers its e-mail (name, and where the data is). */
  hostingProvider?: string | null;
  mailProvider?: string | null;
}

export type LegalSlug = 'regulamin' | 'polityka-prywatnosci' | 'cookies' | 'umowa-powierzenia';

/** The version accepted at registration (AuthenticationService.TERMS_VERSION). */
export const LEGAL_VERSION = '2026-11';
export const LEGAL_VERSION_LABEL = 'listopad 2026';

export interface LegalDoc {
  slug: LegalSlug;
  /** Name in the navigation and the heading. */
  title: string;
  /** One line under the heading and in the list of documents. */
  lead: string;
  meta: { title: string; description: string };
}

export const LEGAL_DOCS: LegalDoc[] = [
  { slug: 'regulamin', title: 'Regulamin', lead: 'Zasady korzystania z platformy Sklepoo: konto, plany i płatności, obowiązki stron, odpowiedzialność i rozwiązanie umowy.',
    meta: { title: 'Regulamin platformy | Sklepoo', description: 'Regulamin świadczenia usług platformy Sklepoo dla sprzedawców: konto, okres próbny, plany, płatności, odpowiedzialność i reklamacje.' } },
  { slug: 'polityka-prywatnosci', title: 'Polityka prywatności', lead: 'Jakie dane przetwarzamy, w jakim celu, jak długo i jakie prawa Ci przysługują.',
    meta: { title: 'Polityka prywatności | Sklepoo', description: 'Jak Sklepoo przetwarza dane osobowe sprzedawców, członków zespołu i osób, które do nas piszą: cele, podstawy, odbiorcy, okresy i prawa.' } },
  { slug: 'cookies', title: 'Polityka plików cookies', lead: 'Jakie pliki cookies i dane w przeglądarce wykorzystujemy na stronie i w panelu Sklepoo.',
    meta: { title: 'Polityka plików cookies | Sklepoo', description: 'Pliki cookies używane przez Sklepoo: sesja panelu, ochrona formularzy i ustawienia zapisywane w przeglądarce. Bez reklamowych i analitycznych.' } },
  { slug: 'umowa-powierzenia', title: 'Umowa powierzenia', lead: 'Umowa powierzenia przetwarzania danych osobowych klientów Twojego sklepu (art. 28 RODO).',
    meta: { title: 'Umowa powierzenia przetwarzania danych | Sklepoo', description: 'Umowa powierzenia przetwarzania danych osobowych klientów sklepów prowadzonych w Sklepoo, zgodna z art. 28 RODO.' } },
];

export function legalDoc(slug: string): LegalDoc | undefined {
  return LEGAL_DOCS.find((d) => d.slug === slug);
}

const missing = (what: string) => `[uzupełnij: ${what}]`;
const line = (v: string | null | undefined) => (v ?? '').replace(/\s*\n\s*/g, ', ').trim() || null;

/** The operator's details as used in the texts; each missing value becomes a visible marker. */
function who(o: PlatformOperator | null | undefined) {
  const name = line(o?.name), address = line(o?.address), taxId = line(o?.taxId), registry = line(o?.registry), email = line(o?.email);
  const mail = email ? `[${email}](mailto:${email})` : missing('adres e-mail operatora');
  return {
    name: name ?? missing('pełna nazwa firmy operatora'),
    address: address ?? missing('adres siedziby'),
    ids: [taxId ? `NIP ${taxId}` : missing('NIP'), registry ?? missing('KRS lub CEIDG oraz REGON')].join(', '),
    mail,
    hosting: line(o?.hostingProvider) ?? missing('dostawca infrastruktury — nazwa i lokalizacja danych'),
    mailer: line(o?.mailProvider) ?? missing('dostawca poczty e-mail — nazwa i lokalizacja danych'),
  };
}

/** The operator in one paragraph, as it opens each document. */
function party(o: PlatformOperator | null | undefined): string {
  const w = who(o);
  return `**${w.name}** z siedzibą pod adresem: ${w.address}, ${w.ids}, adres e-mail: ${w.mail}`;
}

export function legalMarkdown(slug: LegalSlug, o: PlatformOperator | null | undefined): string {
  switch (slug) {
    case 'regulamin': return terms(o);
    case 'polityka-prywatnosci': return privacy(o);
    case 'cookies': return cookies(o);
    case 'umowa-powierzenia': return dpa(o);
  }
}

// ------------------------------------------------------------------------------------------------------ Regulamin

function terms(o: PlatformOperator | null | undefined): string {
  const w = who(o);
  return `## 1. Postanowienia ogólne

1. Niniejszy regulamin (dalej: **Regulamin**) określa zasady świadczenia drogą elektroniczną usług platformy Sklepoo, dostępnej na stronie Sklepoo i w panelu sklepu (dalej: **Platforma**).
2. Usługodawcą jest ${party(o)} (dalej: **Usługodawca**).
3. Regulamin jest regulaminem, o którym mowa w art. 8 ustawy z dnia 18 lipca 2002 r. o świadczeniu usług drogą elektroniczną. Regulamin jest udostępniany nieodpłatnie na stronie Platformy w formie, która umożliwia jego pobranie, utrwalenie i wydrukowanie.
4. Platforma jest przeznaczona dla przedsiębiorców, którzy chcą prowadzić sklep internetowy. Z Platformy nie mogą korzystać konsumenci działający w celach niezwiązanych z działalnością gospodarczą lub zawodową.

## 2. Definicje

- **Sprzedawca** — przedsiębiorca (osoba fizyczna prowadząca działalność gospodarczą, osoba prawna albo jednostka organizacyjna z zdolnością prawną), który zawarł z Usługodawcą umowę o świadczenie usług Platformy.
- **Konto** — konto użytkownika Platformy, chronione adresem e-mail i hasłem albo logowaniem przez Google, z którego korzysta Sprzedawca i osoby, które zaprosił do zespołu.
- **Panel** — część Platformy, w której Sprzedawca zarządza Sklepem: produktami, zamówieniami, klientami, wyglądem, treściami, ustawieniami, zespołem i subskrypcją.
- **Sklep** — sklep internetowy Sprzedawcy prowadzony na Platformie, dostępny dla Klientów pod adresem w domenie Platformy lub w domenie Sprzedawcy.
- **Klient** — osoba, która odwiedza Sklep lub składa w nim zamówienie. Stroną umowy sprzedaży z Klientem jest zawsze Sprzedawca, a nie Usługodawca.
- **Plan** — pakiet usług Platformy o zakresie, limitach i cenie opisanych w Cenniku.
- **Cennik** — aktualne zestawienie Planów i ich cen, dostępne na stronie Platformy w zakładce Cennik.
- **Subskrypcja** — odpłatne korzystanie z wybranego Planu w okresach rozliczeniowych miesięcznych albo rocznych.
- **Okres próbny** — bezpłatny okres korzystania z Platformy po założeniu Sklepu, o długości wskazanej w Cenniku.
- **Treści** — wszelkie dane, teksty, zdjęcia, opisy produktów, dokumenty i inne materiały wprowadzane do Platformy przez Sprzedawcę lub w jego imieniu.

## 3. Wymagania techniczne

1. Do korzystania z Platformy potrzebne są: urządzenie z dostępem do internetu, aktualna wersja przeglądarki internetowej z włączoną obsługą JavaScript i plików cookies oraz aktywny adres e-mail.
2. Panel korzysta z pliku cookie sesji, bez którego zalogowanie nie jest możliwe. Szczegóły opisuje [Polityka plików cookies](/cookies).
3. Usługodawca nie odpowiada za brak dostępu do Platformy wynikający z niespełnienia powyższych wymagań lub z działania usług dostawców internetu po stronie Sprzedawcy.

## 4. Zawarcie umowy i Konto

1. Umowa o świadczenie usług Platformy zostaje zawarta z chwilą założenia Konta. Zakładając Konto, Sprzedawca akceptuje Regulamin i potwierdza zapoznanie się z [Polityką prywatności](/polityka-prywatnosci).
2. Do założenia Konta potrzebne są imię, nazwisko, adres e-mail i hasło albo zalogowanie przez konto Google. Adres e-mail podany przy rejestracji wymaga potwierdzenia linkiem wysłanym przez Platformę.
3. Osoba zakładająca Konto w imieniu Sprzedawcy oświadcza, że jest do tego umocowana. Dane podane przy rejestracji i w ustawieniach Sklepu muszą być prawdziwe i aktualne.
4. Sprzedawca odpowiada za zachowanie poufności danych logowania i za działania wykonane z jego Konta. Usługodawca zaleca używanie silnego, niepowtarzalnego hasła i włączenie weryfikacji dwuetapowej w ustawieniach Konta.
5. Sprzedawca może zapraszać do zespołu Sklepu inne osoby i nadawać im role o określonym zakresie uprawnień. Sprzedawca odpowiada za działania osób, którym nadał dostęp, jak za własne.
6. W razie podejrzenia nieuprawnionego dostępu do Konta Sprzedawca powinien niezwłocznie zmienić hasło i poinformować Usługodawcę pod adresem ${w.mail}.

## 5. Okres próbny

1. Po założeniu Sklepu Sprzedawca może bezpłatnie korzystać z Platformy w Okresie próbnym, w zakresie Planu wskazanego w Cenniku jako dostępny w Okresie próbnym.
2. Przed końcem Okresu próbnego Platforma przypomina o jego zakończeniu wiadomością e-mail. Okres próbny nie przechodzi automatycznie w płatną Subskrypcję — aby korzystać z Platformy dalej, Sprzedawca wybiera Plan i opłaca go w Panelu.
3. Jeżeli Sprzedawca nie opłaci Planu do końca Okresu próbnego, Sklep przestaje przyjmować nowe zamówienia, a Panel służy wyłącznie do obsługi złożonych zamówień, zwrotów, wysyłek, faktur i wiadomości od Klientów, na zasadach z § 8 ust. 3–4. Dane Sklepu pozostają zachowane, a po opłaceniu Subskrypcji Sklep wraca do sprzedaży.

## 6. Plany, opłaty i płatności

1. Zakres usług, limity i ceny Planów określa Cennik. Ceny w Cenniku są cenami netto, do których dolicza się podatek VAT według obowiązującej stawki. Kwota do zapłaty jest pokazywana w Panelu przed płatnością.
2. Subskrypcja jest opłacana z góry za okres miesięczny albo roczny, zgodnie z wyborem Sprzedawcy.
3. Płatności za Subskrypcję realizowane są w Panelu za pośrednictwem operatora płatności wskazanego w Panelu. Płatność za kolejny okres jest udostępniana w Panelu przed końcem bieżącego okresu, a Platforma przypomina o niej wiadomościami e-mail.
4. Faktura za Subskrypcję jest wystawiana na dane firmy Sprzedawcy podane w ustawieniach Sklepu. Sprzedawca odpowiada za ich poprawność.
5. Usługodawca nie pobiera prowizji od sprzedaży w Sklepie, chyba że Cennik dla danego Planu wyraźnie stanowi inaczej. Opłaty operatorów płatności, przewoźników i innych usług, które Sprzedawca podłącza do Sklepu, Sprzedawca rozlicza bezpośrednio z ich dostawcami.
6. Zmiana Cennika nie dotyczy okresu rozliczeniowego, który został już opłacony. O zmianie cen Usługodawca informuje Sprzedawcę co najmniej 14 dni przed rozpoczęciem okresu, którego zmiana dotyczy.

## 7. Zmiana Planu i anulowanie Subskrypcji

1. Sprzedawca może zmienić Plan w Panelu w każdej chwili.
2. Przejście na wyższy Plan następuje od razu. Sprzedawca dopłaca różnicę za pozostałą część okresu rozliczeniowego, a niewykorzystana część dotychczasowego Planu jest zaliczana na poczet nowego.
3. Przejście na niższy Plan następuje od końca opłaconego okresu rozliczeniowego. Jeżeli dane Sklepu przekraczają limity niższego Planu, Panel wskaże, co należy ograniczyć.
4. Sprzedawca może w Panelu anulować Subskrypcję. Subskrypcja pozostaje aktywna do końca opłaconego okresu i nie jest odnawiana. Do tego czasu Sprzedawca może wznowić Subskrypcję.
5. Opłaty za rozpoczęty okres rozliczeniowy nie podlegają zwrotowi, z zastrzeżeniem bezwzględnie obowiązujących przepisów prawa oraz § 13 ust. 3.

## 8. Brak płatności

1. Jeżeli płatność za kolejny okres nie wpłynie w terminie, Sklep działa nadal przez 7 dni (okres karencji). W tym czasie Platforma przypomina o płatności.
2. Po upływie okresu karencji bez płatności Subskrypcja wygasa i Sklep przestaje przyjmować nowe zamówienia. Dane Sklepu pozostają zachowane, a po opłaceniu Subskrypcji Sklep wraca do sprzedaży od razu.
3. Przez 60 dni od wygaśnięcia albo zakończenia Subskrypcji Klienci, którzy złożyli zamówienia wcześniej, mogą korzystać z konta w Sklepie, sprawdzić status zamówienia, opłacić złożone zamówienie, pobrać zakupione pliki, zgłosić zwrot lub reklamację i skontaktować się ze Sprzedawcą, a w Sklepie pozostają dostępne regulamin i inne strony informacyjne. Sprzedawca może w tym czasie w Panelu realizować i wysyłać zamówienia, rozpatrywać zwroty, wystawiać faktury, odpowiadać na wiadomości i realizować żądania dotyczące danych osobowych. Funkcje marketingowe są wstrzymane.
4. Po upływie 60 dni Sklep pokazuje Klientom wyłącznie informację, że jest nieczynny, wraz z danymi kontaktowymi Sprzedawcy. Obsługa złożonych zamówień, zwrotów i reklamacji pozostaje obowiązkiem Sprzedawcy wobec Klientów niezależnie od stanu Subskrypcji.

## 9. Obowiązki Sprzedawcy

1. Sprzedawca prowadzi Sklep we własnym imieniu i na własny rachunek. To Sprzedawca jest stroną umów zawieranych z Klientami i odpowiada za ich wykonanie, w tym za dostawę, reklamacje, zwroty i odstąpienie od umowy.
2. Sprzedawca odpowiada za zgodność Sklepu z przepisami prawa, w szczególności z przepisami o prawach konsumenta, ochronie danych osobowych (RODO), świadczeniu usług drogą elektroniczną, informowaniu o cenach i obniżkach (w tym o najniższej cenie z 30 dni przed obniżką), podatkach i fakturowaniu.
3. Platforma udostępnia wzory dokumentów Sklepu (np. regulaminu, polityki prywatności, polityki zwrotów). Wzory mają charakter pomocniczy — Sprzedawca uzupełnia je i dostosowuje do swojej działalności i odpowiada za ich treść.
4. Sprzedawca, który przetwarza w Sklepie dane osobowe Klientów, jest ich administratorem. Usługodawca przetwarza te dane w imieniu Sprzedawcy na podstawie [Umowy powierzenia](/umowa-powierzenia), która stanowi integralną część umowy o świadczenie usług Platformy.
5. Sprzedawca nie może za pośrednictwem Platformy:
   - oferować towarów ani usług, których sprzedaż jest zakazana lub wymaga zezwoleń, których Sprzedawca nie posiada;
   - publikować Treści bezprawnych, naruszających prawa osób trzecich (w tym prawa autorskie i znaki towarowe), wprowadzających w błąd lub obraźliwych;
   - wysyłać niezamówionej informacji handlowej ani prowadzić działań typu phishing;
   - podejmować prób obejścia zabezpieczeń, limitów lub uprawnień, uzyskania dostępu do danych innych sklepów, testów obciążeniowych lub testów bezpieczeństwa bez zgody Usługodawcy;
   - korzystać z Platformy w sposób, który zakłóca jej działanie lub nadmiernie ją obciąża.

## 10. Treści i prawa własności intelektualnej

1. Prawa do Treści przysługują Sprzedawcy lub osobom, od których Sprzedawca je uzyskał. Sprzedawca udziela Usługodawcy niewyłącznej, nieodpłatnej licencji na przechowywanie, przetwarzanie i wyświetlanie Treści w zakresie potrzebnym do świadczenia usług Platformy, na czas trwania umowy.
2. Platforma, jej oprogramowanie, szablony Sklepu, grafiki, znak Sklepoo i dokumentacja są chronione prawem. Sprzedawca może z nich korzystać wyłącznie w ramach Platformy, w zakresie wynikającym z Planu i na czas trwania umowy.
3. Usługodawca może zablokować dostęp do Treści, jeżeli otrzyma wiarygodną informację o ich bezprawnym charakterze lub urzędowe zawiadomienie, informując o tym Sprzedawcę i podając przyczynę, chyba że przepisy prawa tego zabraniają.

## 11. Dostępność Platformy

1. Usługodawca dokłada należytej staranności, aby Platforma działała w sposób ciągły i bezpieczny.
2. Usługodawca może przeprowadzać prace serwisowe. O planowanych pracach, które mogą ograniczyć działanie Sklepu, Usługodawca informuje z wyprzedzeniem, w miarę możliwości w porach najmniejszego ruchu.
3. Usługodawca rozwija Platformę i może zmieniać jej funkcje, o ile zmiana nie pozbawia Sprzedawcy istotnych funkcji opłaconego Planu w trakcie okresu rozliczeniowego.
4. Funkcje dostarczane przez dostawców zewnętrznych (np. operatorów płatności, przewoźników, systemy integracji) działają na zasadach tych dostawców. Usługodawca nie odpowiada za przerwy i zmiany po ich stronie.

## 12. Odpowiedzialność

1. Usługodawca odpowiada wobec Sprzedawcy za niewykonanie lub nienależyte wykonanie umowy na zasadach ogólnych, z ograniczeniami wskazanymi poniżej.
2. Usługodawca nie odpowiada za utracone korzyści Sprzedawcy, a jego łączna odpowiedzialność wobec Sprzedawcy jest ograniczona do kwoty opłat zapłaconych przez Sprzedawcę za Subskrypcję w okresie 12 miesięcy przed zdarzeniem, które spowodowało szkodę.
3. Ograniczenia z ust. 2 nie dotyczą szkody wyrządzonej umyślnie ani przypadków, w których wyłączenie lub ograniczenie odpowiedzialności jest niedopuszczalne z mocy prawa.
4. Usługodawca nie odpowiada za Treści Sprzedawcy, za umowy zawierane przez Sprzedawcę z Klientami ani za działania i zaniechania dostawców usług, które Sprzedawca samodzielnie podłączył do Sklepu.

## 13. Reklamacje

1. Reklamacje dotyczące Platformy można składać na adres ${w.mail} albo przez [formularz kontaktowy](/kontakt). Reklamacja powinna zawierać nazwę Sklepu, adres e-mail Konta i opis problemu.
2. Usługodawca rozpatruje reklamację w terminie 14 dni od jej otrzymania i odpowiada na adres e-mail, z którego ją wysłano.
3. Jeżeli reklamacja dotyczy przerwy w działaniu Platformy z przyczyn leżących po stronie Usługodawcy, Usługodawca może przyznać Sprzedawcy przedłużenie Subskrypcji lub zwrot proporcjonalnej części opłaty.

## 14. Czas trwania i rozwiązanie umowy

1. Umowa jest zawarta na czas nieokreślony.
2. Sprzedawca może w każdej chwili zakończyć korzystanie z Platformy: anulować Subskrypcję w Panelu, a następnie zgłosić żądanie usunięcia Konta i Sklepu na adres ${w.mail}. Przed usunięciem Sprzedawca może pobrać dostępne w Panelu eksporty danych (np. produktów i listy subskrybentów newslettera).
3. Usługodawca może rozwiązać umowę z zachowaniem 30-dniowego okresu wypowiedzenia z ważnych przyczyn, w szczególności zaprzestania świadczenia usług Platformy, informując Sprzedawcę wiadomością e-mail. Opłata za niewykorzystany, opłacony okres zostaje zwrócona.
4. Usługodawca może rozwiązać umowę bez okresu wypowiedzenia albo zablokować Sklep, jeżeli Sprzedawca rażąco lub uporczywie narusza Regulamin lub przepisy prawa (w szczególności § 9 ust. 5), po bezskutecznym wezwaniu do zaprzestania naruszeń, chyba że wezwanie nie jest możliwe lub celowe ze względu na charakter naruszenia.
5. Po rozwiązaniu umowy dane Sklepu są usuwane zgodnie z [Umową powierzenia](/umowa-powierzenia) i [Polityką prywatności](/polityka-prywatnosci), z wyjątkiem danych, które Usługodawca musi przechowywać na podstawie przepisów prawa.

## 15. Przedsiębiorcy na prawach konsumenta

Osoba fizyczna prowadząca jednoosobową działalność gospodarczą, która zawiera umowę bezpośrednio związaną z jej działalnością, ale niemającą dla niej charakteru zawodowego (art. 385⁵ Kodeksu cywilnego), korzysta z ochrony przewidzianej w przepisach o klauzulach niedozwolonych i z prawa odstąpienia od umowy zawartej na odległość w terminie 14 dni. Postanowienia Regulaminu ograniczające odpowiedzialność Usługodawcy nie mają do niej zastosowania w zakresie, w jakim byłyby sprzeczne z tymi przepisami.

## 16. Zmiany Regulaminu

1. Usługodawca może zmienić Regulamin z ważnych przyczyn, w szczególności zmiany przepisów prawa, zmiany zakresu lub sposobu świadczenia usług albo konieczności zapewnienia bezpieczeństwa Platformy.
2. O zmianie Usługodawca informuje Sprzedawcę wiadomością e-mail i w Panelu co najmniej 14 dni przed jej wejściem w życie. Sprzedawca, który nie akceptuje zmian, może do dnia ich wejścia w życie rozwiązać umowę ze skutkiem natychmiastowym i otrzymać zwrot opłaty za niewykorzystany, opłacony okres.

## 17. Postanowienia końcowe

1. Prawem właściwym dla umowy jest prawo polskie.
2. Spory wynikające z umowy rozstrzyga sąd powszechny właściwy dla siedziby Usługodawcy, z zastrzeżeniem § 15.
3. W sprawach nieuregulowanych w Regulaminie stosuje się przepisy Kodeksu cywilnego i ustawy o świadczeniu usług drogą elektroniczną.
4. Regulamin obowiązuje w wersji ${LEGAL_VERSION} (${LEGAL_VERSION_LABEL}). Wersja Regulaminu zaakceptowana przy rejestracji jest zapisywana przy Koncie.`;
}

// ---------------------------------------------------------------------------------------------- Polityka prywatności

function privacy(o: PlatformOperator | null | undefined): string {
  const w = who(o);
  return `## 1. Kto jest administratorem danych

Administratorem Twoich danych osobowych jest ${party(o)} (dalej: **Sklepoo** lub **my**).

We wszystkich sprawach dotyczących danych osobowych możesz pisać na adres ${w.mail}.

## 2. Kogo dotyczy ta polityka

Polityka opisuje, jak przetwarzamy dane:

- osób, które zakładają Konto w Sklepoo i prowadzą sklep (sprzedawców) oraz osób zaproszonych do zespołu sklepu;
- osób, które piszą do nas przez formularz kontaktowy lub e-mailem;
- osób odwiedzających stronę Sklepoo.

**Dane klientów sklepów prowadzonych w Sklepoo** przetwarza w pierwszej kolejności sprzedawca — to on jest ich administratorem i informuje o tym w polityce prywatności swojego sklepu. Sklepoo przetwarza te dane wyłącznie w imieniu sprzedawcy, na podstawie [Umowy powierzenia](/umowa-powierzenia).

## 3. Jakie dane przetwarzamy

- **Dane Konta:** imię, nazwisko, adres e-mail, skrót hasła (samego hasła nie przechowujemy), a przy logowaniu przez Google — identyfikator konta Google i adres e-mail z tego konta; informacja o akceptacji Regulaminu i jej wersji; ustawienia weryfikacji dwuetapowej.
- **Dane sklepu i rozliczeń:** nazwa sklepu, dane firmy (nazwa, adres, NIP), dane kontaktowe sklepu, wybrany plan, historia płatności za subskrypcję. Danych kart płatniczych nie przechowujemy — obsługuje je operator płatności.
- **Dane zespołu:** adres e-mail osoby zaproszonej, jej rola w sklepie i status zaproszenia.
- **Dane techniczne i bezpieczeństwa:** adres IP, informacje o przeglądarce i urządzeniu, czas logowania, dane sesji oraz wpisy w dzienniku zdarzeń (kto i kiedy wykonał ważną operację w panelu).
- **Dane z formularza kontaktowego:** imię i nazwisko, adres e-mail, temat i treść wiadomości.

## 4. Cele i podstawy prawne

- **Założenie i prowadzenie Konta, świadczenie usług platformy, obsługa subskrypcji i płatności** — art. 6 ust. 1 lit. b (wykonanie umowy).
- **Wysyłanie wiadomości związanych z usługą** (potwierdzenie adresu e-mail, zaproszenia do zespołu, przypomnienia o okresie próbnym i płatnościach, powiadomienia o bezpieczeństwie) — art. 6 ust. 1 lit. b.
- **Wystawianie dokumentów sprzedaży i prowadzenie rozliczeń** — art. 6 ust. 1 lit. c (obowiązek prawny wynikający z przepisów podatkowych i o rachunkowości).
- **Zapewnienie bezpieczeństwa platformy**, wykrywanie nadużyć, ochrona kont przed nieuprawnionym dostępem, prowadzenie dziennika zdarzeń — art. 6 ust. 1 lit. f (nasz prawnie uzasadniony interes).
- **Odpowiedź na wiadomość z formularza kontaktowego** i dalsza korespondencja — art. 6 ust. 1 lit. f (prawnie uzasadniony interes polegający na odpowiadaniu na pytania), a jeśli pytanie dotyczy zawarcia umowy — art. 6 ust. 1 lit. b.
- **Ustalenie, dochodzenie lub obrona roszczeń** — art. 6 ust. 1 lit. f.

Nie wykorzystujemy Twoich danych do profilowania ani do zautomatyzowanego podejmowania decyzji wywołujących wobec Ciebie skutki prawne.

## 5. Komu przekazujemy dane

Dane przekazujemy wyłącznie podmiotom, które pomagają nam świadczyć usługę, na podstawie umów zapewniających ochronę danych:

- dostawca infrastruktury (serwery, bazy danych, przechowywanie plików) — ${w.hosting};
- dostawca usługi wysyłki wiadomości e-mail — ${w.mailer};
- Cloudflare, Inc. — ochrona formularzy przed botami (Cloudflare Turnstile);
- operator płatności obsługujący płatności za subskrypcję — w zakresie potrzebnym do przeprowadzenia płatności;
- Google — jeżeli logujesz się przez konto Google (Google działa wtedy jako odrębny administrator danych swojego konta);
- podmioty świadczące nam usługi księgowe i prawne — w zakresie potrzebnym do rozliczeń i obrony roszczeń;
- organy publiczne — gdy obowiązek przekazania danych wynika z przepisów prawa.

Jeżeli sam podłączysz do sklepu usługi zewnętrzne (np. operatora płatności, przewoźnika, system integracji lub fakturowania), dane przekazywane do tych usług trafiają do nich na Twoje polecenie, na zasadach umowy, którą zawierasz z ich dostawcą.

## 6. Przekazywanie danych poza EOG

Co do zasady przetwarzamy dane w Europejskim Obszarze Gospodarczym. Jeżeli dostawca usługi (np. Cloudflare lub Google) przetwarza dane poza EOG, odbywa się to na podstawie decyzji Komisji Europejskiej stwierdzającej odpowiedni stopień ochrony (w tym EU–US Data Privacy Framework) albo standardowych klauzul umownych przyjętych przez Komisję. Kopię zabezpieczeń możesz uzyskać, pisząc na adres ${w.mail}.

## 7. Jak długo przechowujemy dane

- **Dane Konta i sklepu** — przez czas trwania umowy, a po jej zakończeniu do upływu terminu przedawnienia roszczeń.
- **Konto, którego adres e-mail nie został potwierdzony** — usuwamy po 30 dniach.
- **Dokumenty rozliczeniowe** — przez 5 lat od końca roku kalendarzowego, w którym upłynął termin płatności podatku, zgodnie z przepisami podatkowymi.
- **Dziennik zdarzeń** — domyślnie przez 2 lata.
- **Dane sesji** — do wylogowania lub wygaśnięcia sesji (po 12 godzinach bezczynności, po 7 dniach przy opcji „Zapamiętaj mnie”, najpóźniej po 30 dniach).
- **Wiadomości z formularza kontaktowego** — przez czas potrzebny do udzielenia odpowiedzi i prowadzenia korespondencji, a następnie do upływu terminu przedawnienia ewentualnych roszczeń.

## 8. Twoje prawa

Masz prawo do:

- dostępu do swoich danych i otrzymania ich kopii;
- sprostowania danych — większość z nich poprawisz samodzielnie w ustawieniach Konta i sklepu;
- usunięcia danych lub ograniczenia ich przetwarzania;
- przenoszenia danych, które przetwarzamy na podstawie umowy;
- wniesienia sprzeciwu wobec przetwarzania opartego na naszym prawnie uzasadnionym interesie;
- wniesienia skargi do Prezesa Urzędu Ochrony Danych Osobowych (ul. Stawki 2, 00-193 Warszawa, [uodo.gov.pl](https://uodo.gov.pl)).

Aby skorzystać z praw, napisz na adres ${w.mail}. Odpowiemy bez zbędnej zwłoki, nie później niż w ciągu miesiąca. Możemy poprosić o potwierdzenie tożsamości, jeśli będzie to konieczne, aby nie ujawnić danych niewłaściwej osobie.

## 9. Czy musisz podać dane

Podanie danych jest dobrowolne, ale bez danych Konta nie możemy założyć Konta ani świadczyć usługi, bez danych rozliczeniowych nie możemy przyjąć płatności za subskrypcję, a bez adresu e-mail — odpowiedzieć na wiadomość z formularza.

## 10. Bezpieczeństwo

Stosujemy środki techniczne i organizacyjne odpowiednie do ryzyka, w szczególności: szyfrowane połączenia (HTTPS), przechowywanie haseł wyłącznie w postaci skrótów (Argon2), szyfrowanie kluczy dostępowych do integracji, oddzielenie danych poszczególnych sklepów, role i uprawnienia w zespole, weryfikację dwuetapową, limity prób logowania oraz dziennik zdarzeń.

## 11. Pliki cookies

Informacje o plikach cookies i danych zapisywanych w przeglądarce znajdziesz w [Polityce plików cookies](/cookies).

## 12. Zmiany polityki

Politykę aktualizujemy, gdy zmienia się sposób przetwarzania danych. O istotnych zmianach informujemy sprzedawców e-mailem lub w panelu. Obecna wersja: ${LEGAL_VERSION} (${LEGAL_VERSION_LABEL}).`;
}

// -------------------------------------------------------------------------------------------------- Polityka cookies

function cookies(o: PlatformOperator | null | undefined): string {
  const w = who(o);
  return `## 1. Czym są pliki cookies

Pliki cookies to niewielkie pliki tekstowe zapisywane w przeglądarce, które strona może odczytać przy kolejnych odwiedzinach. Podobnie działa pamięć lokalna przeglądarki (localStorage), w której strona może zapisać ustawienia.

Ta polityka dotyczy strony Sklepoo i panelu sklepu, prowadzonych przez ${party(o)}. Sklepy internetowe prowadzone w Sklepoo mają własne polityki plików cookies, za które odpowiadają ich sprzedawcy.

## 2. Krótko

- Używamy wyłącznie plików cookies i danych w przeglądarce, które są **niezbędne** do działania strony i panelu: utrzymania zalogowania, ochrony przed nieuprawnionymi żądaniami i ochrony formularzy przed botami.
- **Nie używamy** plików cookies reklamowych ani analitycznych i nie śledzimy Cię między stronami.
- Na zapisanie niezbędnych plików cookies nie jest wymagana zgoda (art. 399 ustawy — Prawo komunikacji elektronicznej), dlatego nie wyświetlamy okna zgody.

## 3. Pliki cookies, których używamy

### Sesja panelu

- Nazwa: **__Host-shopivo_session** (w środowiskach bez HTTPS: **shopivo_session**)
- **Cel:** utrzymanie zalogowania w panelu.
- **Czas:** do wylogowania lub wygaśnięcia sesji — po 12 godzinach bezczynności, po 7 dniach przy opcji „Zapamiętaj mnie”, najpóźniej po 30 dniach.
- **Właściwości:** dostępny tylko dla serwera (HttpOnly), wysyłany wyłącznie przez HTTPS, niedostępny dla sklepów w domenie platformy.

### Ochrona przed nieuprawnionymi żądaniami

- Nazwa: **__Host-XSRF-TOKEN** (w środowiskach bez HTTPS: **XSRF-TOKEN**)
- **Cel:** zabezpieczenie panelu przed atakami CSRF — potwierdza, że operacja została wykonana z panelu Sklepoo.
- **Czas:** do zamknięcia przeglądarki.
- **Właściwości:** HttpOnly, wysyłany wyłącznie przez HTTPS.

### Ochrona formularzy przed botami

Formularz kontaktowy jest chroniony usługą Cloudflare Turnstile. Usługa może zapisywać i odczytywać w przeglądarce informacje potrzebne do odróżnienia człowieka od bota. Dostawcą jest Cloudflare, Inc. — szczegóły znajdziesz w [polityce prywatności Cloudflare](https://www.cloudflare.com/privacypolicy/).

## 4. Dane zapisywane w przeglądarce

- **sv-overview-period** (localStorage, panel) — zapamiętuje okres wybrany na stronie Przegląd, aby po powrocie nie trzeba go było wybierać ponownie. Nie zawiera danych osobowych i pozostaje w przeglądarce do jej wyczyszczenia.

## 5. Jak zarządzać plikami cookies

Pliki cookies możesz usunąć lub zablokować w ustawieniach przeglądarki. Zablokowanie plików cookies niezbędnych uniemożliwi zalogowanie do panelu. Instrukcje znajdziesz w pomocy swojej przeglądarki (Chrome, Firefox, Safari, Edge).

## 6. Kontakt

Pytania dotyczące plików cookies możesz kierować na adres ${w.mail}. Więcej o przetwarzaniu danych przeczytasz w [Polityce prywatności](/polityka-prywatnosci).

Obecna wersja: ${LEGAL_VERSION} (${LEGAL_VERSION_LABEL}).`;
}

// ------------------------------------------------------------------------------------------------ Umowa powierzenia

function dpa(o: PlatformOperator | null | undefined): string {
  const w = who(o);
  return `## 1. Strony i zawarcie umowy

1. Umowa powierzenia przetwarzania danych osobowych (dalej: **Umowa**) zostaje zawarta między Sprzedawcą jako **administratorem** a ${party(o)} jako **podmiotem przetwarzającym** (dalej: **Sklepoo**).
2. Umowa jest zawierana wraz z umową o świadczenie usług platformy Sklepoo, w chwili akceptacji [Regulaminu](/regulamin), i obowiązuje przez czas jej trwania. Pojęcia pisane wielką literą mają znaczenie nadane im w Regulaminie.
3. Umowa realizuje wymagania art. 28 ust. 3 rozporządzenia Parlamentu Europejskiego i Rady (UE) 2016/679 (**RODO**).

## 2. Przedmiot, charakter i cel przetwarzania

1. Sprzedawca powierza Sklepoo przetwarzanie danych osobowych w zakresie i celu niezbędnym do świadczenia usług platformy: prowadzenia Sklepu, przyjmowania i obsługi zamówień, kont Klientów, zwrotów, opinii, newslettera, wysyłki wiadomości e-mail w imieniu Sklepu oraz przekazywania danych do usług zewnętrznych, które Sprzedawca podłączył do Sklepu.
2. Przetwarzanie obejmuje operacje takie jak: zbieranie, utrwalanie, przechowywanie, porządkowanie, przeglądanie, wykorzystywanie, udostępnianie na polecenie Sprzedawcy, ograniczanie, usuwanie i anonimizowanie danych — wykonywane w systemach informatycznych Platformy.

## 3. Rodzaje danych i kategorie osób

1. **Kategorie osób:** Klienci Sklepu (w tym osoby składające zamówienia bez konta), osoby posiadające konto w Sklepie, subskrybenci newslettera Sklepu, osoby wystawiające opinie, osoby kontaktujące się ze Sklepem.
2. **Rodzaje danych:** imię i nazwisko, adres e-mail, numer telefonu, adresy dostawy i rozliczeniowe, nazwa firmy i NIP (dla zakupów firmowych), historia zamówień, zwrotów i płatności (bez danych kart płatniczych), wybrane metody dostawy i płatności, listy ulubionych produktów, treść opinii, zgody marketingowe wraz z datą i źródłem, adres IP i dane techniczne związane z korzystaniem ze Sklepu.
3. Sprzedawca nie powierza przetwarzania szczególnych kategorii danych (art. 9 RODO) ani danych dotyczących wyroków skazujących (art. 10 RODO) i nie powinien ich zbierać za pośrednictwem Platformy.

## 4. Obowiązki Sklepoo

Sklepoo:

1. przetwarza dane wyłącznie na udokumentowane polecenie Sprzedawcy. Poleceniem jest Umowa, Regulamin oraz działania Sprzedawcy w Panelu (np. włączenie integracji, wysyłka wiadomości, eksport lub usunięcie danych). Jeżeli polecenie narusza w ocenie Sklepoo przepisy o ochronie danych, Sklepoo niezwłocznie informuje o tym Sprzedawcę;
2. zapewnia, że osoby upoważnione do przetwarzania danych zobowiązały się do zachowania tajemnicy;
3. stosuje środki bezpieczeństwa, o których mowa w art. 32 RODO, opisane w § 6;
4. pomaga Sprzedawcy wywiązać się z obowiązku odpowiadania na żądania osób, których dane dotyczą — przede wszystkim przez funkcje Panelu (wgląd w dane Klienta, ich poprawianie, eksport, anonimizacja konta Klienta);
5. pomaga Sprzedawcy wywiązać się z obowiązków z art. 32–36 RODO, uwzględniając charakter przetwarzania i dostępne informacje;
6. udostępnia Sprzedawcy informacje potrzebne do wykazania spełnienia obowiązków z art. 28 RODO.

## 5. Dalsze powierzenie (podprocesorzy)

1. Sprzedawca udziela Sklepoo ogólnej zgody na korzystanie z usług dalszych podmiotów przetwarzających. Sklepoo nakłada na nie obowiązki ochrony danych nie mniejsze niż wynikające z Umowy i odpowiada za ich działania jak za własne.
2. O zamiarze dodania lub zmiany dalszego podmiotu przetwarzającego Sklepoo informuje Sprzedawcę e-mailem lub w Panelu co najmniej 14 dni wcześniej. Sprzedawca może w tym terminie wnieść uzasadniony sprzeciw. Jeżeli strony nie dojdą do porozumienia, Sprzedawca może rozwiązać umowę o świadczenie usług ze skutkiem natychmiastowym.
3. Usługi zewnętrzne, które Sprzedawca sam podłącza do Sklepu (np. operatorzy płatności, przewoźnicy, systemy integracji, fakturowania i porównywarki cen), nie są dalszymi podmiotami przetwarzającymi Sklepoo. Dane trafiają do nich na polecenie Sprzedawcy, na podstawie umowy, którą Sprzedawca zawiera bezpośrednio z ich dostawcą.
4. Jeżeli dalszy podmiot przetwarzający przetwarza dane poza Europejskim Obszarem Gospodarczym, odbywa się to na podstawie decyzji stwierdzającej odpowiedni stopień ochrony albo standardowych klauzul umownych Komisji Europejskiej.
5. Aktualnymi dalszymi podmiotami przetwarzającymi są:
   - ${w.hosting} — serwery, bazy danych i przechowywanie plików;
   - ${w.mailer} — wysyłka wiadomości e-mail Sklepu;
   - Cloudflare, Inc. — ochrona formularzy Sklepu przed botami (Cloudflare Turnstile).

## 6. Środki bezpieczeństwa

Sklepoo stosuje w szczególności następujące środki:

- szyfrowanie połączeń (HTTPS/TLS) między przeglądarką, Sklepem i Panelem;
- logiczne oddzielenie danych każdego Sklepu — dostęp do danych jest zawsze weryfikowany po stronie serwera dla konkretnego Sklepu i użytkownika;
- role i uprawnienia członków zespołu Sklepu, weryfikację dwuetapową dla kont oraz obowiązkową weryfikację dwuetapową dla pracowników Sklepoo z dostępem administracyjnym;
- przechowywanie haseł wyłącznie w postaci skrótów (Argon2) i szyfrowanie kluczy dostępowych do integracji;
- limity prób logowania i liczby żądań oraz ochronę formularzy przed botami;
- dziennik zdarzeń rejestrujący ważne operacje w Panelu;
- przetwarzanie zdjęć bez metadanych (np. lokalizacji GPS);
- ograniczanie dostępu pracowników Sklepoo do danych do przypadków niezbędnych do świadczenia usługi i obsługi zgłoszeń.

## 7. Naruszenia ochrony danych

1. Sklepoo zgłasza Sprzedawcy stwierdzenie naruszenia ochrony danych osobowych bez zbędnej zwłoki, nie później niż w ciągu 48 godzin od jego stwierdzenia, na adres e-mail właściciela Sklepu.
2. Zgłoszenie zawiera informacje dostępne w chwili zgłoszenia, wymagane przez art. 33 ust. 3 RODO, i jest uzupełniane w miarę ustalania kolejnych okoliczności.

## 8. Audyt

1. Sprzedawca ma prawo sprawdzić, czy Sklepoo przestrzega Umowy — w pierwszej kolejności przez pisemne pytania, na które Sklepoo odpowiada w terminie 14 dni.
2. Jeżeli odpowiedzi nie są wystarczające, Sprzedawca może przeprowadzić audyt lub zlecić go niezależnemu audytorowi zobowiązanemu do poufności, po uprzedzeniu Sklepoo co najmniej 14 dni wcześniej, w sposób nienaruszający bezpieczeństwa danych innych sklepów i nieutrudniający działania Platformy.

## 9. Zakończenie przetwarzania

1. Po zakończeniu umowy o świadczenie usług Sklepoo usuwa powierzone dane, chyba że przepisy prawa nakazują ich dalsze przechowywanie. Przed zakończeniem umowy Sprzedawca może pobrać dane za pomocą eksportów dostępnych w Panelu albo zwrócić się o ich przekazanie na adres ${w.mail}.
2. Po wygaśnięciu Subskrypcji, a przed rozwiązaniem umowy, dane Sklepu pozostają zachowane i chronione. Sklep nie przyjmuje nowych zamówień, a dane Klientów są przetwarzane wyłącznie w zakresie potrzebnym do obsługi złożonych zamówień, zwrotów, reklamacji i wiadomości, zgodnie z Regulaminem.

## 10. Odpowiedzialność i postanowienia końcowe

1. Sklepoo odpowiada za szkody spowodowane przetwarzaniem na zasadach art. 82 RODO oraz Regulaminu.
2. W sprawach nieuregulowanych Umową stosuje się Regulamin, RODO i przepisy prawa polskiego. W razie sprzeczności między Umową a Regulaminem w zakresie ochrony danych osobowych pierwszeństwo ma Umowa.
3. Umowa obowiązuje w wersji ${LEGAL_VERSION} (${LEGAL_VERSION_LABEL}).`;
}
