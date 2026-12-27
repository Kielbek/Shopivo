# Format szablonów sklepu (silnik v2)

Szablon to katalog `templates/<nazwa>/` z HTML-em i CSS-em projektanta podzielonym na sekcje. Silnik w serwerze witryny (`frontend/apps/storefront/src/engine/`) składa z nich strony na serwerze. Wygląd jest 1:1 z projektem, bo to ten sam kod. Dane sklepu (produkty, kategorie, koszyk) i to, co sprzedawca może edytować, są oznaczone w szablonie.

Stan: **etap 2 zakończony**. Sklepy na szablonie v2 mają w wyglądzie szablonu każdą stronę:
- główną, katalog, kategorię, wyszukiwanie, produkt, koszyk, ulubione;
- zamówienie i potwierdzenie;
- strony informacyjne i blog;
- logowanie, rejestrację, potwierdzenie konta, reset hasła;
- konto (zamówienia, zwroty, opinie, adresy, ustawienia) i zamówienie w koncie ze zgłoszeniem zwrotu;
- potwierdzenie newslettera z maila, opinię z zaproszenia e-mail (`/opinia`) i 404 (także dla nieznanych adresów).

Przed 404 serwer sprawdza przekierowania 301 sklepu. Sklep na szablonie v2 nie korzysta już z aplikacji Angular.

## Struktura pakietu

```
templates/bawiloo/
  template.json        kod, nazwa, wersja (x.y.z), branże, pliki CSS/JS, mapa stron i grup
  styles.css           CSS projektu bez zmian + @font-face + blok „Shopivo additions”
  layout/theme.liquid  szkielet HTML: <head>, nagłówek, treść strony, stopka
  sections/*.liquid    sekcje: HTML + {% schema %} z ustawieniami do edycji
  snippets/*.liquid    fragmenty wielokrotnego użytku ({% render 'product-card', product: p %})
  pages/*.json         domyślny układ każdej strony: index, catalog, product, cart, favorites, not_found,
                       checkout, order, page (strona/wpis), blog, auth (logowanie, rejestracja, potwierdzenie,
                       reset hasła), account, account_order, newsletter — każdy szablon ma własny wygląd każdej z nich
  groups/*.json        nagłówek i stopka (wspólne dla wszystkich stron)
  assets/              grafiki, fonty, skrypt szablonu (template.js)
```

Pakiety wczytują się przy starcie serwera witryny (`SHOPIVO_TEMPLATES_DIR` albo `templates/` obok katalogu roboczego). Uszkodzony pakiet zostaje pominięty, a błąd trafia do logu. Testy (`engine.spec.ts`) wczytują wszystkie pakiety i sprawdzają je.

Sklep korzysta z silnika v2, gdy kod jego szablonu (`theme.code`) odpowiada kodowi pakietu. Pozostałe sklepy i ścieżki obsługuje Angular.

## Sekcja

```liquid
<section id="{{ section.settings.anchor }}">
  <h2{{ section | edit: 'heading' }}>{{ section.settings.heading }}</h2>
  {% for block in section.blocks %}
    <article{{ block | block_attrs }}><h3{{ block | edit: 'title' }}>{{ block.settings.title }}</h3></article>
  {% endfor %}
  {% for product in section.settings.products.items %}{% render 'product-card', product: product %}{% endfor %}
</section>

{% schema %}
{ "name": "Wyróżnione produkty",
  "settings": [ { "id": "heading", "type": "text", "label": "Nagłówek", "default": "NOWOŚCI", "max": 60 },
                { "id": "products", "type": "product_list", "label": "Produkty", "default": { "source": "bestsellers", "count": 6 } } ],
  "blocks": [ { "type": "benefit", "name": "Korzyść", "settings": [ … ] } ],
  "max_blocks": 8 }
{% endschema %}
```

`"requires"` (opcjonalnie: `promotion`, `release`, `free_shipping`) — dane z panelu, bez których sekcja nie ma sensu. Edytor pokazuje wtedy, co i gdzie ustawić; sama sekcja w trybie edycji rysuje `{% render 'shop-editor-notice', title: …, text: … %}` (widoczne tylko w edytorze), a klientom nie pokazuje nic.

`"blog_posts": N` (opcjonalnie, 1–12) — sekcja dostaje `section.posts`: N najnowszych opublikowanych wpisów bloga (te same pola co `blog.posts`). Przy wyłączonym blogu lista jest pusta i silnik w ogóle nie pyta o wpisy; sekcja powinna wtedy (albo bez wpisów) nic nie pokazywać klientom — w trybie edycji może pokazać podpowiedź. Przykład: `sections/blog-posts.liquid` w Velmirze.

### Typy ustawień

| Typ | Wartość zapisana | W szablonie |
|---|---|---|
| `text`, `textarea` | tekst (`max` znaków) | tekst; `| lines` zamienia nowe linie na `<br>` |
| `url` | `/ścieżka`, `#kotwica`, `https://…`, `mailto:`, `tel:`, `legal:PRIVACY` (strona prawna sklepu) | `{{ x | link }}` |
| `image` | `asset:plik.webp` (grafika szablonu) albo id zdjęcia z biblioteki sklepu | obiekt `{w400, w1200, width, height}`; `| image_url: 'w1200'`, `| image_srcset` |
| `select`, `number`, `checkbox`, `color` | wartość z listy / liczba w `min..max` / tak-nie / `#rrggbb` | wartość |
| `datetime` | `"2026-12-05T20:00"` — czas polski (Europe/Warsaw, z czasem letnim) albo pusty | obiekt `{value, iso (UTC), past, label ("5 grudnia 2026 20:00"), remaining: {d, h, m, s}}` albo `nil` |
| `point` | `{x, y}` — położenie w % szerokości i wysokości obrazu (0,1 %); z `"default": null` punkt może być pusty | obiekt `{x, y}` albo `nil`; w trybie edycji `{{ block \| pin: 'position', 'position_mobile' }}` pozwala przeciągać punkt w podglądzie (obszar: `data-shop-pin-area`, opcjonalnie `data-shop-pin-media` dla położenia na telefonie; zmienne CSS `--x --y --xm --ym`) |
| `product` | slug produktu (pusty = brak) | produkt z `price`, `compare_at`, `url`… albo `nil` |
| `product_list` | `{source, category?, count}`; źródła: `newest`, `bestsellers`, `sale`, `last_pieces`, `top_rated`, `back_in_stock`, `category` | `{items: [produkt…], url}` |
| `category_list` | `{mode: 'top'}` albo `{mode: 'selected', slugs: […]}` | lista kategorii; ze schematowym `"products_per_category": N` każda kategoria ma `items` (pierwsze N produktów) |
| `promotion` | id promocji czasowej albo `""` | `nil` albo `{name, discount ("−20%"), running, scheduled, ended, ends {iso, label, past, remaining}, starts, url ("/produkty?promocja=…"), items}` — `items` (do 8 produktów) tylko gdy trwa. „Baner kampanii” z wybraną promocją pokazuje się tylko w trakcie i bierze jej koniec, rabat (gdy pole wyróżnienia puste) i produkty |
| `link_list` | `[{label, url}]` | lista linków |

Zapisana wartość, która nie pasuje do schematu (np. po zmianie szablonu), jest zastępowana wartością domyślną. Strona zawsze się wyświetla.

### Obiekty w szablonie

- `shop`: `name`, `currency`, `categories` (główne), `all_categories` (wszystkie; kategoria ma `id`, `parent_id`, `name`, `slug`, `url`, `image`), `menu_custom` (`true`, gdy sprzedawca ustawił własne menu w panelu), `menu` (menu nagłówka `[{label, url}]`: z panelu „Strony i blog → Menu sklepu”, a bez niego główne kategorie; nagłówek każdego szablonu ma ustawienie `menu_source`: `store` (domyślnie) albo `links` — własne linki z bloków. Nagłówek, który zna tylko własne bloki linków (tekst + adres) i nie ma `menu_source`, dostaje to ustawienie od silnika (storefront i backend) z domyślną wartością `links`, więc wygląda jak w paczce; przy `store` silnik wypełnia te same bloki pozycjami menu sklepu, bez zmian w pliku szablonu), `legal_links`, `free_shipping_from` (najniższy próg darmowej dostawy aktywnych metod, w groszach, albo `nil`).
- `cart`: `item_count`, `subtotal`, `lines[]` (`name`, `variant_title`, `quantity`, `unit_price`, `line_total`, `url`, `image`, `color`, `available`), `checkout_ready`.
- **produkt:** `id`, `slug`, `url`, `name`, `price`, `has_range`, `compare_at`, `on_sale`, `discount` (%), `lowest_30d` (Omnibus), `available`, `sold_out`, `image`, `images` (zdjęcie główne i drugie — np. na podmianę po najechaniu), `color`.
  - `sold_out`: nic do kupienia (brak stanu, bez sprzedaży na zamówienie) i nie jest to zapowiedziana premiera. Karta, która sama oznacza niedostępne produkty (`unless product.available`, `product.available == false`, `product.sold_out`), zostaje bez zmian; do każdej innej karty silnik przy wczytaniu pakietu wstawia wspólną etykietę `{% render 'shop-sold-out', product: product %}` (wygląd z `--shop-*`) — plik szablonu się nie zmienia. Czy wyprzedane w ogóle trafiają do listy, decyduje sprzedawca w panelu (Magazyn → „Wyprzedane produkty w sklepie”: pokazuj, na końcu listy, ukryj) — robi to serwer, szablon nic nie filtruje.
  - `color` to główny kolor zdjęcia, liczony przy wgrywaniu. Tła kart są przyciemniane tym kolorem.
- **strona produktu:** `product` (z `variants`, `images`, `breadcrumbs`, `category_name`, `description`) i `related`. Jeśli szablon sam wypisuje warianty w `<select name="variant">` jako „nazwa — cena”, a wszystkie warianty mają tę samą cenę, silnik usuwa z opcji „ — cena”.
- **katalog:** `catalog` (`items`, `total`, `page`, `total_pages`, `q`, `category`, `category_name`, `sort`, `sale`, `drops`, `prev_url`, `next_url`). `drops` = lista `/premiery` (produkty z zapowiedzianą premierą, od najbliższej); silnik podaje wtedy `category_name: 'Premiery'`, więc każdy szablon tytułuje ją jak kategorię.
- **ulubione:** `favorites`.
- **premiera produktu (drop):** produkt i karta mają `release` (`iso`, `label`, `short`, `remaining`) dopóki premiera nie nadeszła, potem `nil`. Formularz zakupu owija się w `{% render 'shop-release-open', product: product %}` … `{% render 'shop-release-close', product: product %}` (licznik, a o czasie formularz), a na kartach zamiast szybkiego dodania: `{% if product.release %}{% render 'shop-release-badge', product: product %}{% else %}…{% endif %}`. Serwer i tak odrzuca zakup przed premierą.
- **elementy wspólne w stylu szablonu:** sekcje „Odliczanie” i „Baner kampanii” oraz pole kodu rabatowego używają części szablonu: `product-card` / `product-grid` (karty produktów w banerze i odliczaniu), `shop-button-class` (klasa przycisku, np. `pill`, `btn`) i `shop-field-class` (klasa pola). Szablon podaje je jako własne fragmenty; kolory przycisków bierze ze schematu sekcji (`--_btn-bg`, `--_btn-ink`) albo stylu kampanii. Wygląd etykiet (promocja, premiera, zastosowany kod) szablon ustawia w swoim `styles.css`.
- **promocja czasowa:** szczegóły produktu mają `promotion` (`name`, `iso`, `label`, `short`, `remaining`, `soon` — ostatnie 24 h) dopóki promocja trwa, inaczej `nil`. Ceny (`price`, `compare_at`, `lowest_30d`) już ją uwzględniają. Pod ceną: `{% render 'shop-promo-note', product: product %}` — nazwa i koniec promocji, w ostatniej dobie licznik, po końcu komunikat z prośbą o odświeżenie (serwer i tak liczy już zwykłą cenę).
- **zamówienie:** `checkout` (`shipping_methods[]` z `price`, `free_from`, `pickup_point`, `kind` (COURIER, PARCEL_LOCKER…), `brand`; `payment_methods[]` z `method`, `label`, `fee`, `brand`, `accepts[]`, `submit_label`; `brand` = `{code, name, logo}` podłączonego kuriera lub operatora albo `nil` — gotowe: `{% render 'shop-brand-logo', brand: m.brand, icon: m.kind %}` (bez marki rysuje neutralny piktogram) i `{% render 'shop-accepts', accepts: p.accepts %}`; `customer` z danymi zalogowanego klienta i jego domyślnym adresem; `captcha_site_key`).
- **potwierdzenie:** `order` (`number`, `items`, `total`, `paid`, `awaiting_online`, `bank_transfer`, `pickup_point`…) albo nic, gdy brak ciasteczka zamówienia.
- **strona i wpis:** `entry` (`kind`, `title`, `blocks` — treść jako dane: nagłówki, akapity, listy, linki; snippet `rich-text` ją rysuje).
  - `entry.faq` — pytania i odpowiedzi z treści strony (szablon może, ale nie musi z tego korzystać): `## Temat`, `### Pytanie?`, pod spodem odpowiedź (akapity, listy). Pola: `intro` (bloki przed pierwszym pytaniem), `topics[]` (`id`, `title`, `questions[]` z `question` i `blocks`), `count`.
- **blog:** `blog` (`posts`, `page`, `total_pages`, `prev_url`, `next_url`).
- **logowanie i spółka:** `auth` (`view`: `login`, `register`, `verify`, `reset_request`, `reset`; `captcha_site_key`; `google` — link „Zaloguj się przez Google”, tylko gdy sklep ma włączone własne klucze, inaczej `nil`; `error` — komunikat po nieudanym logowaniu przez Google). Gotowe fragmenty: `{% render 'shop-google-button', auth: auth, terms: terms_url %}` (parametry `label`, `position: 'after'`, `btn_class`, `or_class`) i `{% render 'shop-auth-error', auth: auth %}`. Zalogowany klient na logowaniu lub rejestracji trafia do `/konto`.
- **konto:** `account` (`tab`, `tabs`, `orders`, `returns`, `reviews`, `addresses`, dane klienta). Gość trafia do logowania z `?powrot=`.
- **zamówienie w koncie:** `account_order` (pozycje, sumy, adres, `awaiting_online`, `return_kinds`, `items[].returnable` i `choices`).
- **newsletter:** `newsletter.action` (`confirm` lub `unsubscribe`).
- **opinia z zaproszenia:** strona bez danych z serwera. Token z linku zna tylko przeglądarka; skrypt wczytuje zamówienie i kopiuje `<template data-shop-review-item>` dla każdego produktu (`[data-shop-review-name]`, pole `productId`, formularz `invite-review`).

Strony konta renderuje serwer: ciasteczko sesji klienta (HttpOnly) trafia tylko do zapytań `/account/…`, razem z nagłówkiem `X-Requested-With` (ochrona CSRF API).
- `page_type`: `index`, `catalog`, `product`, `cart`, `favorites`, `not_found`.

Filtry: `money` (`{{ p.price | money: p.currency }}` daje „17,99 zł”), `lines`, `link`, `asset_url`, `image_url`, `image_srcset`, `edit`, `block_attrs` oraz standardowe filtry Liquid.

Bezpieczeństwo:
- Wszystko, co wypisuje szablon, jest **escapowane**. Wyjątkiem są tylko filtry platformy `lines`, `edit` i `block_attrs`, które same escapują swoje wejście.
- Linki przechodzą przez `safeLink`, który odrzuca `javascript:`, `//host` i `http:`.
- Fragmenty `snippets/` są w pamięci; Liquid nie czyta plików w trakcie renderowania.

## Zachowanie sklepu: atrybuty `data-shop-*`

Skrypt platformy (`engine/runtime/shop.js`, adres `/_shop/runtime.js`) podpina się pod atrybuty w HTML-u projektu, więc wygląd zostaje z szablonu:

| Atrybut | Działanie |
|---|---|
| `button[data-shop-add][data-product=slug]` | dodaje do koszyka; produkt z wariantami otwiera swoją stronę |
| `form[data-shop-add-form]` z polami `variant`, `quantity` | dodanie ze strony produktu |
| `[data-shop-variants]` (snippet `shop-variant-picker`), `template[data-shop-variant-price="{id}"]`, `template[data-shop-variant-omnibus="{id}"]`, `[data-shop-price]`, `[data-shop-omnibus]` | wybór wariantu przyciskami / kolorami, cena i Omnibus wybranego wariantu |
| `[data-shop-fav=productId]` (`data-on`/`data-off`, `data-aria-on`/`data-aria-off`) | ulubione: `aria-pressed`, tekst, etykieta |
| `[data-shop-cart-set=variantId][data-quantity=n]` | ustawia ilość (0 = usuń), potem odświeża sekcję |
| `[data-shop-cart-count]`, `[data-shop-cart-label="Koszyk ({count})"]`, `[data-shop-fav-count]`, `[data-shop-fav-label]` | liczniki i etykiety |
| `form[data-shop-newsletter]` (pole `email`, zgoda) + `[data-shop-status]` | zapis do newslettera (double opt-in) |
| `form[data-shop-filter]` + `[data-shop-region]` | filtry katalogu: wyniki podmieniają się bez przeładowania, adres się aktualizuje |
| `[data-shop-toast]` | komunikaty „Dodano do koszyka” |
| `form[data-shop-checkout]` | zamówienie: pola `email`, `phone`, `firstName`, `lastName`, `line1`, `postalCode`, `city`, `shippingMethodId` (`data-price`, `data-free-from`, `data-pickup`), `paymentMethod` (`data-fee`; `data-submit-label` zmienia napis przycisku zamówienia, np. „Zamawiam i płacę przez Przelewy24”), `invoice`, `companyName`, `taxId`, `customerNote`, `termsAccepted`, `marketingConsent`; sumy w `[data-shop-total="shipping|fee|total"]`; paczkomaty w `[data-shop-pickup=methodId]`; błędy w `[data-shop-error]`; walidacja jak na serwerze |
| `[data-shop-toggle=x]` + `[data-shop-when=x]` | pokazuje część formularza po zaznaczeniu pola (np. faktura) |
| `[data-shop-captcha="klucz"]` | Cloudflare Turnstile, gdy sklep ma włączone zabezpieczenie (zamówienie, newsletter) |
| `[data-shop-order]` (`data-wait`), `[data-shop-order-pay]` | potwierdzenie: czeka na płatność online, ponowna płatność |
| `form[data-shop-form="akcja"]` + `[data-shop-error]`, `[data-shop-status]`, `[data-shop-done]` | formularze konta; akcje: `login`, `register`, `verify`, `reset-request`, `reset`, `profile`, `password`, `delete-account`, `address`, `address-delete`, `review`, `return`, `logout`, `order-pay`, `invite-review`. Nazwy pól jak w API. Szablon wybiera tylko akcję, adres zapytania zna skrypt. |
| `[data-shop-needs-link-token]` (+ `[data-shop-link-missing]`) | strony z linku e-mail: token z `#t=` jest zabierany z paska adresu i używany przez formularz |
| `[data-shop-address-edit='{json}']`, `[data-shop-hide-form]` | otwiera formularz adresu (wypełniony lub pusty) i go zamyka |
| `[data-shop-newsletter-link="confirm|unsubscribe"]` + `[data-state]` | potwierdza zapis albo wypisuje z newslettera od razu po wejściu |

Koszyk i ulubione:
- Token koszyka jest w ciasteczku `shopivo_cart`, a ulubione w `shopivo_fav`. Dzięki temu serwer sam rysuje stronę koszyka i ulubionych.
- Te same dane trafiają do localStorage pod kluczami strony zamówienia (`shopivo.cart`, `sf-wishlist`). Klient ma jeden koszyk w całym sklepie.

Po zmianie koszyka skrypt pobiera ponownie wyrenderowaną sekcję: `GET /_shop/sections?path=/koszyk&ids=main`.

Skrypt szablonu (`assets/template.js`) zawiera tylko zachowania z projektu, np. slider i dopasowanie menu.

## Adresy i pamięć podręczna

- `/_t/<kod>/<wersja>/styles.css` i `/_t/<kod>/<wersja>/<plik>`: pliki pakietu, cache 1 rok. Nowa wersja pakietu to nowy adres.
- Strony: `Cache-Control: private, no-cache`, bo licznik koszyka zależy od ciasteczka.
- Podgląd (`?podglad=`): `no-store` i `noindex`.
- Podgląd szablonu z galerii (`?szablon=KOD`): silnik renderuje pakiet z przykładowym katalogiem (`/api/v1/storefront/demo/KOD`).
  Wybór trwa w ciasteczku sesyjnym `shopivo_template_demo`; `?szablon=` albo `?podglad=` go kończy.
  W tym trybie silnik nie czyta koszyka, konta, zamówień, dokumentu sklepu ani stron sklepu, a skrypt sklepu odrzuca każdą zmianę (POST).
  Na dole strony jest pasek „Podgląd szablonu · Zamknij”; strona ma `no-store` i `noindex`.
- SEO: `<title>`, `canonical`, `og:*`, a na stronie produktu JSON-LD `Product`.
- `/_shop/runtime.js?v=<hash>` i `/_shop/shared.css?v=<hash>`: cache 1 rok (`immutable`); hash zmienia się razem z plikiem. Serwer witryny kompresuje odpowiedzi (gzip) od 1 kB.

## Szybkość strony (Core Web Vitals)

- **Mniejsze kopie zdjęć.** `python3 templates/_tools/image-variants.py templates/<szablon>` tworzy obok dużych grafik (> 60 kB) kopie `<nazwa>.w400.webp`, `.w800`, `.w1200`, `.w1600`. Silnik dołącza je do oryginału: `image_srcset` wypisuje je w `srcset`, a `image_url: 'w400'`/`'w1200'` wskazuje najbliższą kopię. Uruchom po dodaniu lub zmianie grafiki (wymaga Pillow).
- **`loading="lazy"` na każdym zdjęciu poza pierwszym ekranem.** Silnik sam zmienia `lazy` na `eager` w pierwszych 6 zdjęciach pierwszej sekcji strony, która ma zdjęcia (hero, siatka produktów, galeria). Pierwsze z nich dostaje `fetchpriority="high"`. Zdjęcia bez `lazy` silnik zostawia bez zmian, więc obraz niżej na stronie bez `lazy` pobiera się od razu i spowalnia stronę.
- **Fonty.** Podstawowy plik każdego fontu (`assets/fonts/*-latin-*.woff2`) warto wczytać z wyprzedzeniem w `layout/theme.liquid`: `<link rel="preload" href="{{ 'fonts/<plik>.woff2' | asset_url }}" as="font" type="font/woff2" crossorigin>`. Bez tego font przychodzi po CSS i podmiana tekstu przesuwa układ.
- **Nic nie chowaj skryptem po pierwszym renderze.** Jeśli `template.js` zwija coś przy starcie (np. filtry pod przyciskiem na telefonie), schowaj to od razu w CSS w `@media (scripting: enabled)`. Bez JS element zostaje widoczny.
- Pomiar: Chromium na profilu Pixel 5, CPU 4× wolniej, 1,6 Mb/s i 150 ms opóźnienia. Cel: LCP < 2,5 s, CLS < 0,1.

## Sekcje kampanii — w każdym szablonie własne

Każdy szablon ma w `sections/` własne sekcje: odliczanie, baner kampanii i pasek darmowej dostawy. Każda ma własny układ, czcionki, kształty i teksty domyślne. Wspólny jest tylko kontrakt:
- **ten sam typ sekcji** i te same identyfikatory ustawień — przy zmianie szablonu sekcja i jej treść zostają;
- **`"requires"`** — dane z panelu, bez których sekcja nie pokazuje się klientom;
- **`"shared": true`** w schemacie — sekcję można dodać także do nagłówka i stopki;
- **atrybuty dla skryptu sklepu**:
  - odliczanie: `data-shop-countdown`, `data-after`, `[data-unit="d|h|m|s"]`, `data-shop-countdown-live` / `-ended`;
  - pasek dostawy: `data-shop-free-shipping`, `data-shop-free-shipping-text`, `data-shop-free-shipping-track`, `data-shop-free-shipping-fill`.

Sekcje:
- **Odliczanie (`countdown`, `requires: release`):**
  - liczy do premiery wybranego produktu (data z karty produktu, nie z sekcji);
  - pokazuje zdjęcie produktu albo własne;
  - bez nadchodzącej premiery sekcja jest ukryta.
- **„Baner kampanii” (`campaign-banner`, `requires: promotion`):**
  - pokazuje promocję czasową: rabat, odliczanie do końca, produkty (z ceną Omnibus);
  - etykieta domyślnie to nazwa promocji;
  - przed startem: ukryty albo zapowiedź z odliczaniem do startu (`data-after="reload"`);
  - po końcu znika sam;
  - układy: duży blok z produktami albo wąski pasek; kolory elementów można zmieniać.
- **„Pasek darmowej dostawy” (`free-shipping-bar`, `requires: free_shipping`):**
  - kwota z ustawień wysyłki (`shop.free_shipping_from`);
  - teksty z `{kwota}` i `{brakuje}` oraz pasek postępu z koszyka.

Nazwa sekcji i wygląd w każdym szablonie:

| Szablon | Odliczanie | Baner kampanii | Pasek dostawy |
| --- | --- | --- | --- |
| Velmira | „Premiera z odliczaniem”: łukowe zdjęcie, cienkie cyfry między liniami | ciemna zieleń, ogromny cienki rabat, łukowe kafelki czasu | cienka linia postępu, wersaliki |
| Nordivo | „Premiera kolekcji”: zdjęcie obok, tabela czasu z liniami, szeryfowa kursywa | grafit, wersaliki, rabat kursywą w terakocie | ciemny pasek, wersaliki |
| Lullora | „Nowość już wkrótce”: miętowa karta, cyfry w okrągłych bąbelkach | błękitna karta, rabat w zielonym kole | miętowy, zaokrąglony postęp |
| Bawiloo | „Nowa zabawka już wkrótce”: złota karta z pierścieniami, kolorowe klocki z cyframi | różowy panel, rabat na „naklejce-gwiazdce” | złoty pasek, postęp w obwódce |

Snippety wspólne (`_shared/snippets`: notka promocji, premiera na karcie, kod rabatowy, logowanie Google) mają styl w `_shared/shared.css` (`/_shop/shared.css?v=…`, ładowany przed CSS szablonu). Szablon dopasowuje go zmiennymi `--shop-*`.

**Kodów rabatowych baner nie pokazuje:** sklep jeszcze ich nie obsługuje przy zamówieniu.

## Harmonogram sekcji („Pokazuj od–do”)

Każda sekcja (poza stronami głównymi `main-…`) może mieć w dokumencie `schedule: {from?, to?}` — czas polski `YYYY-MM-DDTHH:mm`, `to` wyłącznie. Poza tym oknem silnik nie renderuje sekcji dla klientów. W edytorze sekcja jest widoczna z opisem terminu (`data-shop-scheduled`), a na liście ma ikonę zegara. Backend sprawdza format i to, że koniec jest po początku.

## Podgląd w galerii panelu

Szablon v2 może mieć zrzuty swojego demo: `tpl:<kod>/preview` (komputer, 16:10) i `tpl:<kod>/preview-phone` (telefon, 9:17). Pliki leżą w `backend/src/main/resources/themes/<kod>/`. Galeria pokazuje je zamiast rysowanej miniatury. Zrzut robimy z `?szablon=KOD` po ukryciu paska podglądu.

## Kolory szablonu (`colors`, `shades` w `template.json`)

Sprzedawca zmienia kolory w edytorze: dla całego sklepu („Kolory szablonu”) i dla pojedynczej sekcji („Kolory tej sekcji”).

- `colors`: role, np. `{ "id": "primary", "label": "Kolor główny — przyciski i ciemne tła", "default": "#28372b", "hexes": ["#28372b"], "vars": ["--shop-accent"] }`. Kolory z `hexes` w CSS szablonu to `var(--c-primary,#28372b)`; `vars` to własne zmienne szablonu ustawiane razem z rolą (np. `--ink`, `--shop-ink` dla sekcji wspólnych). Rola `page` to tło strony (`body`).
- `shades`: odcienie ról (np. ciemniejsza zieleń w gradiencie) — `var(--c-primary-6,#3d5140)`; po zmianie koloru roli sklep liczy je `color-mix(in oklab, <kolor> N%, black|white)`, więc proporcje zostają.
- **Panel koszyka i ulubionych** daje silnik: linki `/koszyk` i `/ulubione` otwierają panel z fragmentem `shop-drawer` (parametry `kind`, `cart`, `favorites`); szablon może dostarczyć własny `snippets/shop-drawer.liquid`. Przyciski w nim używają zwykłych akcji `data-shop-cart-set` i `data-shop-fav`. Nagłówek dostaje od silnika ustawienie `cart_drawer` (`drawer` / `page`).
- Szablon, którego CSS używa ról bez wartości zapasowej (`var(--c-primary)`) albo którego `default` roli nie ma w jej `hexes`, dostaje od silnika całą domyślną paletę z `template.json` (`base_colors`); kolory sprzedawcy ją nadpisują. Dzięki temu paczki autorów wyglądają jak w projekcie bez przerabiania ich CSS.
- Generuje i uaktualnia to `node frontend/tools/template-colors.mjs` (przypisuje odcienie do najbliższej roli w OKLab; idempotentny). Bez wybranych kolorów sklep wygląda dokładnie jak oryginał.
- Dokument sklepu: `colors` (paleta) i `sections.<id>.colors` (kolory jednej sekcji) — tylko role szablonu, `#rrggbb`. Silnik wstawia `<style id="shop-colors">:root{…}</style>` po arkuszu szablonu, a kolory sekcji jako zmienne na jej opakowaniu (`data-shop-bg` daje sekcji tło roli `page`).
- Baner kampanii ma jeden styl — szablonu — i własne kolory elementów (tło, tekst, etykieta, przycisk). Ustawienie usunięte z sekcji w aktualizacji szablonu (np. dawne „Styl”) jest przy zapisie pomijane, nie blokuje sklepu.

## Podglądy sekcji w „Dodaj sekcję” (`assets/previews/`)

Okno „Dodaj sekcję” w edytorze pokazuje każdą sekcję jako obrazek `assets/previews/<typ-sekcji>.webp` (640 px szerokości, wycinek 1280 × 717 widoku komputera) — wczytuje się od razu, bez renderowania. Obrazki powstają z danych demo szablonu:

```bash
node frontend/tools/section-previews.mjs http://<dowolny-sklep>:4000 [bawiloo,velmira]
```

Skrypt otwiera `/_shop/editor/section?type=<typ>&szablon=<KOD>` (sekcja sama, z domyślną treścią z pierwszej strony szablonu, która jej używa, bez nagłówka i stopki) i zapisuje WebP. Uruchom go po dodaniu lub zmianie wyglądu sekcji. Gdy obrazka brak, panel pokazuje sekcję na żywo (ten sam adres z tokenem podglądu sklepu, z danymi sklepu).

## Zasady przenoszenia projektu 1:1

1. CSS projektu kopiujemy bez zmian. Klasy dodane przez platformę muszą istnieć w CSS projektu. Inaczej trafiają do bloku „Shopivo additions”. Test `uses only classes its stylesheet defines` tego pilnuje.
2. Przykładowe dane z JS projektu (produkty, koszyk w localStorage, logowanie demo) zastępujemy prawdziwymi danymi sklepu.
3. Fonty serwujemy z witryny, bez Google Fonts. Font bez polskich liter mapujemy na podobny z pełnym alfabetem (Bawiloo: „Fredoka” → pliki Baloo 2).
4. Wymogi prawne mają pierwszeństwo przed 1:1:
   - przy obniżkach pokazujemy najniższą cenę z 30 dni;
   - dopisek „demo” w newsletterze usuwamy;
   - szablon niczego nie obiecuje za sprzedawcę („Darmowa dostawa” zmieniona na „Szybka dostawa”).
5. Zgodność sprawdzamy zrzutami ekranu oryginału i sklepu na komputerze i telefonie, z tymi samymi danymi.


## Dokument sklepu i edytor (etap 3)

Sklep nie kopiuje szablonu. Zapisuje tylko to, co zmienił: dokument `{ pages: { <strona>: PageDoc }, groups: { header, footer } }`. Strony i grupy pominięte w dokumencie biorą wygląd domyślny szablonu, więc poprawki szablonu nadal do nich trafiają.

- **Backend** (`themes/TemplatePackages`, `TemplateDocValidator`, `TemplateDocs`):
  - schematy sekcji i strony domyślne czyta z `templates/` w classpath (pom.xml dołącza pliki `.json` i `.liquid`, bez grafik);
  - przy zapisie waliduje dokument tymi samymi regułami co silnik witryny. Odrzuca:
    - nieznane sekcje, elementy i ustawienia;
    - za długie teksty i niebezpieczne linki;
    - zdjęcia spoza biblioteki sklepu;
    - usunięcie stałej części strony (`main-…`, nagłówek, stopka);
    - przekroczenie `max_blocks`, więcej niż 40 sekcji na stronie i więcej niż 300 KB treści.
- **Tabele:** `store_templates` (szkic, wersja opublikowana, wersja do kontroli zapisów równoległych) i `store_template_versions` (każda publikacja, ostatnie 30).
- **API panelu:**
  - `GET /api/v1/tenants/{t}/template` zwraca schematy, wartości domyślne, stan i wersje;
  - `PUT …/template/draft` przyjmuje `{doc, version}`, a nieaktualna wersja daje `VERSION_CONFLICT`;
  - `POST …/template/publish` publikuje też wybór szablonu;
  - `POST …/template/versions/{id}/restore` przywraca wersję jako szkic.
- **Witryna:** `GET /api/v1/storefront/template` zwraca wersję opublikowaną, a z ważnym tokenem podglądu szkic (`no-store`).

**Edytor** (panel `features/template-editor/`, a dla szablonów v2 adres `/sklep/:t/edytor-wygladu`):
- **Środek:** prawdziwa witryna w ramce (`?podglad=…&edycja=1`).
  - Nakładka `/_shop/editor.js` rysuje ramkę z nazwą przy najechaniu.
  - Kliknięcie zaznacza sekcję lub element.
  - Teksty (`text`, `textarea`) edytuje się w miejscu, jako czysty tekst. Zdjęcie otwiera bibliotekę.
  - Pasek przy zaznaczeniu ma akcje: wyżej, niżej, powiel, ukryj, usuń.
  - W trybie edycji kliknięcia nie prowadzą do innych stron i nic nie trafia do koszyka.
- **Lewa kolumna:** wybór strony (15 rodzajów), nagłówek, sekcje strony i ich elementy z przeciąganiem, „+ Dodaj sekcję” (nowa sekcja dostaje treść z miejsca, gdzie szablon jej używa), „+ element”, stopka.
- **Prawa kolumna:** formularz zaznaczenia zbudowany ze schematu (tekst, link z podpowiedziami, zdjęcie, wybór, liczba, kolor, lista produktów, kategorie, kolumny linków).
- **Góra:**
  - status zapisu;
  - cofnij i ponów (Ctrl+Z, Ctrl+Shift+Z; pisanie w jednym polu to jeden krok);
  - komputer, tablet, telefon;
  - historia publikacji;
  - „Opublikuj”.
- **Zapis:** szkic zapisuje się sam (0,7 s po zmianie). Podgląd przerysowuje serwer z niezapisanego dokumentu: `POST /_shop/editor/render` z tokenem podglądu, a serwer niczego nie zapisuje.

Protokół ramki (postMessage tylko między panelem a witryną, z kontrolą pochodzenia):
- witryna wysyła do panelu: `shop:ready`, `shop:select`, `shop:text`, `shop:action`, `shop:image`, `shop:rendered`;
- panel wysyła do witryny: `shop:names`, `shop:render {doc}`, `shop:selected`.

Szablon dostaje zdarzenie `shop:section-load` na każdej przerysowanej sekcji, żeby ponownie podpiąć swoje skrypty (np. slider).
