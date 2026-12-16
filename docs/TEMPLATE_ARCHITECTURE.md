# Architektura szablonów (silnik v3) — plan zaakceptowany

Cel: każdy sklep wygląda jak produkt premium, a nowa funkcja nie wymaga ręcznego „łatania” każdego szablonu z osobna.
Wzorem jest podział ról, jaki stosuje Shopify (Online Store 2.0 i jego motywy, np. Dawn). Wzorujemy się na zasadach,
nie kopiujemy kodu ani wyglądu.

## 1. Co jest dziś nie tak

Silnik nie tylko dostarcza dane i zachowanie, ale też sam rysuje część wyglądu:

| Element | Kto rysuje dziś | Skutek |
|---|---|---|
| Obudowa panelu koszyka / ulubionych (`shop.js` → `drawerShell()`, boczny pasek) | silnik (JS) | każdy szablon dostaje ten sam wysuwany pasek; DISTRICT trzeba było przerobić ręcznie |
| Baner zgody na cookies (`consentBanner()`) | silnik (JS): treść, zachowanie, znaczniki | wygląd z tokenów (`_shared/shared.css`) i reguł `.shop-consent` w `styles.css` szablonu (etap 5, zrobione) |
| Wybór kraju przy telefonie (`enhancePhone()`) | silnik (JS) | jw. |
| Lista paczkomatów, „Wczytuję…”, „Szukam…” | silnik (JS) | jw. |
| 21 wspólnych snippetów + `main-faq` + `_shared/shared.css` | wspólny wygląd | szablony nadpisują tylko klasy przycisku i pola; reszta ma wygląd „ogólny” |
| Checkout, zamówienie, konto | każdy szablon osobno (6 × `main-checkout`, `main-order`, `main-account`…) | 6 implementacji najważniejszego ekranu sprzedaży, każda o innej jakości |

Każda nowa funkcja (koszyk, FAQ, premiery) przychodzi więc z wyglądem silnika. Potem trzeba ją dopasowywać w każdym szablonie
i łatwo coś przeoczyć, bo nic nie mówi, gdzie został wygląd domyślny.

## 2. Model docelowy: trzy warstwy

### A. Witryna — w całości szablonu
Strony, sekcje, karty produktów, nagłówek i stopka, **panel koszyka i ulubionych**, wyszukiwarka, FAQ, blog, notki promocji,
„wyprzedane”, wybór wariantu, komunikaty (toast), puste stany i stany ładowania.

- Silnik **nie tworzy żadnego HTML-a** na witrynie. Daje dane (obiekty Liquid), akcje (`data-shop-*`, API w JS) i zdarzenia.
- Panel koszyka jest **sekcją szablonu** (`sections/cart-drawer.liquid`), tak jak w motywach Shopify. Silnik po zmianie koszyka
  renderuje ją od nowa na serwerze (`/_shop/sections`) i podmienia. To, czy panel wysuwa się z boku, czy opada spod nagłówka
  jak w DISTRICT, decyduje wyłącznie CSS szablonu.
- Skrypt silnika tylko przełącza stany: `is-open`, `is-loading`, `aria-expanded`, blokada przewijania, pułapka fokusu, Esc.
  Szablon może dodać własny JS (animacje), korzystając z publicznego API `window.Shop` i zdarzeń
  (`shop:cart:updated`, `shop:favorites:updated`, `shop:drawer:open`…).

### B. Zakup — wspólny, dopracowany raz, w barwach sklepu
**Checkout, potwierdzenie zamówienia i konto klienta** mają wspólne widoki platformy, tak jak checkout
Shopify. Wygląda spójnie z szablonem dzięki tokenom z szablonu: logo, kolory, fonty, zaokrąglenia, styl przycisków.

- Jeden ekran można dopracować do poziomu premium: walidacja na żywo, paczkomaty, telefon z krajem, płatności, telefon
  komórkowy, dostępność. Nie trzeba tego robić sześć razy.
- Mniej pracy przy każdym nowym szablonie, a ekran, który decyduje o sprzedaży, jest zawsze najlepszy.
- Elementy, które dziś rysuje JS (telefon z krajem, paczkomaty), trafiają tutaj, czyli do warstwy, która jest wspólna z założenia.

### C. Nakładki platformy — wspólne z powodów prawnych, stylowane tokenami
Baner zgody na cookies (RODO / ePrivacy) i znak „Podgląd szablonu”. Zachowanie i treść pozostają jednakowe, a wygląd
(kolory, font, zaokrąglenia, pozycja) pochodzi z tokenów szablonu. Szablon może podać własną wersję w `snippets/consent.liquid`.

## 3. Kontrakt szablonu

Plik `docs/TEMPLATE_CONTRACT.md` (do napisania w etapie 1) wymienia każdy element warstwy A. Do każdego podaje:
- plik w szablonie (np. `sections/cart-drawer.liquid`);
- dostępne dane (np. `cart.items`, `cart.total`, `favorites`);
- akcje i atrybuty (np. `data-shop-cart-set`, `data-shop-drawer-close`);
- wymagane stany: pusty, ładowanie, błąd, telefon.

Elementy wymagane w pierwszej wersji: panel koszyka, panel ulubionych, wyszukiwarka z podpowiedziami, FAQ, toast,
notka promocji, kod rabatowy, „wyprzedane”, wybór wariantu, przycisk Google, komunikat błędu logowania, premiera
(odliczanie / zamknięta), filtry kategorii, lista i karta bloga, tokeny dla warstw B i C (`template.json → brand`).

`_shared` zostaje tylko jako **rezerwa** dla szablonów w trakcie budowy. Nie jest już domyślnym wyglądem.

## 4. Kontrola jakości (odpowiednik Theme Check i wymagań Theme Store)

1. **Test kontraktu**, uruchamiany w CI dla każdego szablonu. Wymienia brakujące elementy, np.
   „DISTRICT: brak `sections/cart-drawer.liquid`”. Szablon w galerii panelu musi mieć komplet.
2. **Zrzuty referencyjne**: każdy element kontraktu × 6 szablonów × 3 szerokości (390 / 768 / 1440) w stanach pustym,
   z danymi i ładowania. Zmiana wyglądu wychodzi przy porównaniu zrzutów.
3. **Próg jakości premium** dla każdego szablonu:
   - Lighthouse na telefonie: wydajność ≥ 90, dostępność ≥ 95;
   - brak przesunięć układu (CLS < 0,1) i brak przewijania w bok;
   - obsługa klawiatury: fokus zamknięty w panelach, Esc zamyka, widoczny fokus;
   - `prefers-reduced-motion`, poprawne polskie odmiany liczebników;
   - żadnych tekstów zastępczych ani zmyślonych danych.

## 5. Etapy

| Etap | Zakres | Gotowe, gdy |
|---|---|---|
| 1. Kontrakt i test | `TEMPLATE_CONTRACT.md`, test kontraktu, raport braków dla 6 szablonów, API `window.Shop` + zdarzenia | test pokazuje rzetelną listę braków; witryny bez zmian |
| 2. Panel koszyka i ulubionych jako sekcja szablonu | silnik przestaje budować obudowę; własny panel w 6 szablonach (DISTRICT jak na Twoim zrzucie) | zrzuty 6 × 3 szerokości, testy, klawiatura |
| 3. Pozostałe elementy warstwy A | FAQ, toast, notki, wyszukiwarka, filtry… każdy szablon we własnym stylu | test kontraktu zielony dla wszystkich 6 |
| 4. Checkout platformy (warstwa B) | jeden checkout premium z tokenami szablonu; telefon i paczkomaty do niego | zakup testowy w 6 szablonach, Lighthouse, zrzuty |
| 5. Baner cookies (warstwa C) | wygląd z tokenów, opcjonalny własny snippet | zrzuty w 6 szablonach |
| 6. Sprzątanie | usunięcie budowania HTML z `shop.js` i zbędnych `_shared` | `shop.js` nie tworzy elementów witryny |

Etapy 2–3 to jednorazowa praca projektowa nad każdym szablonem. Każda kolejna funkcja zaczyna się od dopisania elementu
do kontraktu, a test od razu pokazuje, którym szablonom brakuje własnej wersji.

## 6. Do decyzji

1. Akceptacja kierunku (warstwy A / B / C).
2. **Konto klienta**: przyjęto warstwę B razem z checkoutem, z zachowaniem istniejących tras i danych.
3. Kto robi wygląd elementów w szablonach autorskich (DISTRICT, AutoMoto): ja w ich stylu, czy autor według kontraktu?


## 7. Implementacja etapów 3–4

- Warstwa A: sześć pakietów ma własne pliki wszystkich 21 elementów kontraktu. Motywy dostarczają własne style komponentów (`component-base.css`, `components.css`), a wspólne atrybuty danych zachowują zachowanie silnika. AutoMoto i District zachowują swój wybór wariantu oraz dotychczasowe FAQ.
- Warstwa B: `templates/_shared/sections/main-checkout.liquid`, `main-order.liquid`, `main-account.liquid`, `main-account-order.liquid` są sekcjami zastrzeżonymi dla platformy. Import pakietu i walidacja panelu używają tej samej definicji, niezależnie od motywu. Nie istnieje sześć alternatywnych formularzy.
- Tokeny: widoki czytają aktywną paletę `--c-*`, typografię `--shop-font` / `--shop-heading-font`, kontrast akcentu `--shop-accent` / `--shop-on-accent` i zaokrąglenie `--shop-platform-radius` z pakietu. Logo pozostaje w nagłówku sklepu. Własny wygląd witryny nie zmienia formularza platformy.
- Kontrakt ustawiono na etap 4: brak elementu warstwy A lub wspólnego ekranu B blokuje CI. Testy zakupowe Playwright renderują rzeczywisty wspólny Liquid w sześciu motywach przy 390, 768 i 1440 px, z izolowanym API testowym (bez realnych zamówień).
- Testy automatyczne i makieta API nie zastępują odrębnych pomiarów Lighthouse, wizualnej akceptacji ekranów i rzeczywistej integracji płatności na środowisku testowym. Pozostawiono wspólny runtime zgód i telefonu/punktów odbioru oraz zapasowe komponenty dla starszych pakietów.

## 8. Kontrola jakości checkoutu i sprzątanie runtime

- `npm run audit:storefront` mierzy przez Lighthouse mobilny checkout każdego z sześciu motywów. Uruchamia właściwy router SSR, silnik Liquid, wersjonowane style, zasoby i skrypty; serwer na loopback dostarcza tylko fikcyjne dane i odrzuca modyfikacje API. W CI używa Chromium z Playwright, zapisuje raporty JSON i podsumowanie jako artefakt `storefront-lighthouse`.
- Pierwsza linia bazowa wszystkich 6 motywów osiągnęła cele: wydajność 97–99, dostępność 96–97 i CLS 0–0,004. Od tej pory progi wydajności 90, dostępności 95 i CLS < 0,1 oraz błąd audytu lub niepoprawne renderowanie blokują CI. To nie jest pomiar realnej sieci, sklepu produkcyjnego ani płatności.
- Wynik wyszukiwania punktów odbioru jest wzorcem HTML w wspólnym snippecie checkoutu. Runtime kopiuje go i uzupełnia wyłącznie tekstem, zachowując możliwość ręcznego wpisania kodu. Test przeglądarkowy weryfikuje odpowiedzi poza kolejnością, nieinterpretowanie danych jako HTML i wybór punktu.
- Audyt zależności produkcyjnych blokuje od teraz podatności od poziomu moderate. Wspólne nakładki telefonu i zgód mają teraz jawny wzorzec w `platform-runtime.liquid`, renderowany raz na stronę. Runtime klonuje go, obsługuje dane, stan i zdarzenia; nie składa już HTML interfejsu. Zapisy preferencji i pełny numer telefonu są testowane w Playwright. Pozostawiono tworzenie skryptów integracji oraz bezpieczną podmianę HTML zwracanego przez renderer.

- Raporty pierwszej linii bazowej wykazały niewystarczający kontrast w stopkach Bawiloo/District/Nordivo, nagłówku newslettera AutoMoto, przycisku Lullora i tekście pomocniczym Velmira. Wszystkie poprawiono w lokalnych stylach motywów. Dodano neutralną ikonę sklepu obsługiwaną przez prawdziwy router, aby przeglądarka nie zgłaszała 404 brakującej ikony.

- Ponowny audyt po korektach: 6/6 checkoutów — dostępność i dobre praktyki 100/100, wydajność 97–98, CLS 0–0,004, kontrast i konsola bez zgłoszonych błędów. CI blokuje przyszłe regresje kontrastu i błędy konsoli.
- Podniesiono wersje wszystkich sześciu pakietów, a adres runtime zawiera hash treści. Nowy HTML nie powinien pobierać starej wersji skryptu ani CSS. Zgoda wyłącznie marketingowa nie uruchamia samodzielnego GA4; ponowne włączenie zgody działa niezależnie od innych integracji. Testy blokują połączenia z prawdziwymi dostawcami.
- Bootstrap Mavena jest ponawiany do trzech razy (wyłącznie pobranie/wersja, nie niezaliczone testy), dystrybucja wrappera jest cache'owana w CI.
