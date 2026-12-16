# Kontrakt szablonu (silnik v3)

> Plik generowany z `apps/storefront/src/engine/contract.ts` poleceniem `npm run template:check -- --write`. Nie edytuj ręcznie.

Szablon rysuje całą witrynę (warstwa A). Silnik nie tworzy HTML-a: daje dane Liquid, akcje (`data-shop-*`), publiczne API
`window.Shop` i zdarzenia `shop:*`. Checkout, zamówienie i konto klienta (warstwa B) oraz baner cookies (warstwa C) są
ekranami platformy w barwach szablonu. Plan: `docs/TEMPLATE_ARCHITECTURE.md`. Stan szablonów: `docs/TEMPLATE_REPORT.md`.

Obecny etap: **4**. Element z „wymagany od” ≤ etap musi istnieć w swojej warstwie (A: motyw, B: platforma), inaczej test kontraktu nie przejdzie.

## API `window.Shop` (wersja 1)

| Wywołanie | Działanie |
|---|---|
| `Shop.cart.get()` | koszyk odwiedzającego albo `null` |
| `Shop.cart.add(variantId, ilość = 1)` | dodaje do koszyka, zwraca koszyk |
| `Shop.cart.set(variantId, ilość)` | ustawia ilość (0 = usuń), zwraca koszyk |
| `Shop.favorites.list()` / `Shop.favorites.has(id)` | ulubione produkty (id) |
| `Shop.drawer.open("cart" \| "favorites")` / `Shop.drawer.close()` | panel koszyka / ulubionych; `false`, gdy sprzedawca wybrał osobne strony |
| `Shop.consent.get()` / `Shop.consent.open()` | wybór gościa `{ analytics, marketing }` (lub `null`) / otwiera baner cookies; `false` w sklepie bez tagów |
| `Shop.toast(tekst)` | komunikat |
| `Shop.refreshSections(ids)` | ponowne renderowanie sekcji strony na serwerze |
| `Shop.on(nazwa, fn)` | nasłuch zdarzenia `shop:<nazwa>`: `fn(detail, zdarzenie)`; zwraca funkcję wyłączającą |

## Zdarzenia (na `document`)

| Zdarzenie | `detail` | Uwagi |
|---|---|---|
| `shop:cart:updated` | `{ cart, count }` | po każdej zmianie koszyka |
| `shop:favorites:updated` | `{ ids, id, added }` | po dodaniu / usunięciu z ulubionych |
| `shop:drawer:open` / `shop:drawer:close` | `{ kind }` | panel koszyka lub ulubionych |
| `shop:toast` | `{ message }` | można anulować (`preventDefault()`) i pokazać własny komunikat |
| `shop:section-load` | `{ id, partial }` (witryna), opcjonalnie bez danych (edytor) | po wymianie HTML; `event.target` to nowy element |

## Elementy

### Warstwa A

#### Karta produktu (`product-card`) — wymagany od etapu 1

- Plik: `snippets/product-card.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `product (name, url, price, compare_at, images, sold_out, release)`
- Akcje: `data-shop-add (szybkie dodanie) lub link do produktu`, `data-shop-fav`
- Stany do zaprojektowania: zwykła, promocja, wyprzedane, premiera

#### Siatka produktów (`product-grid`) — wymagany od etapu 1

- Plik: `snippets/product-grid.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `products`
- Stany do zaprojektowania: z produktami, pusta

#### Najniższa cena z 30 dni (Omnibus) (`omnibus`) — wymagany od etapu 1

- Plik: `snippets/omnibus.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `product.lowest_30d`
- Akcje: `data-shop-omnibus`
- Stany do zaprojektowania: przy promocji

#### Pusty stan (`empty`) — wymagany od etapu 1

- Plik: `snippets/empty.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `title`, `text`, `link`
- Stany do zaprojektowania: koszyk, ulubione, wyniki, zamówienia

#### Tytuł strony (`page-title`) — wymagany od etapu 1

- Plik: `snippets/page-title.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `text`

#### Treść stron i wpisów (`rich-text`) — wymagany od etapu 1

- Plik: `snippets/rich-text.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `blocks (nagłówki, akapity, listy, cytaty, zdjęcia, produkty)`

#### Tekst z wyróżnieniami (`rich-inline`) — wymagany od etapu 1

- Plik: `snippets/rich-inline.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `parts`

#### Formularz kontaktowy (`contact-form`) — wymagany od etapu 1

- Plik: `snippets/contact-form.liquid`
- Bez pliku w szablonie: błąd — element jest obowiązkowy
- Dane: `shop.captcha_site_key`
- Akcje: `data-shop-form="contact"`, `data-shop-captcha`, `data-shop-error`, `data-shop-done`
- Stany do zaprojektowania: pusty, błędy pól, wysyłanie, wysłano

#### Klasy przycisku (`button-class`) — wymagany od etapu 1

- Plik: `snippets/shop-button-class.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared` (wspólne części użyją ogólnego przycisku)

#### Klasy pola formularza (`field-class`) — wymagany od etapu 1

- Plik: `snippets/shop-field-class.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared` (wspólne części użyją ogólnego pola)

#### Komunikat (toast) (`toast`) — wymagany od etapu 1

- Plik: `layout/theme.liquid#data-shop-toast`
- Bez pliku w szablonie: błąd — element jest obowiązkowy (komunikaty (np. „Dodano do koszyka”) nie pojawią się)
- Akcje: `data-shop-toast`, `Shop.toast(text)`, `zdarzenie shop:toast`
- Stany do zaprojektowania: widoczny, ukryty

#### Panel koszyka i ulubionych (`cart-drawer`) — wymagany od etapu 2

- Plik: `sections/cart-drawer.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Wymagane w pliku: `data-shop-drawer-root`, `data-shop-drawer`, `data-shop-drawer-close`, `id="shop-drawer-title"` — cały panel, z tłem i animacją, rysuje sekcja; silnik wstawia ją do strony, otwiera, zamyka i odświeża
- Dane: `kind (cart | favorites)`, `cart (lines, item_count, subtotal, total, discount, checkout_ready)`, `favorites (karty produktów)`, `shop.free_shipping_from`
- Akcje: `data-shop-drawer-root`, `data-shop-drawer`, `data-shop-drawer-close`, `data-shop-cart-set`, `data-shop-fav`, `data-shop-add`, `Shop.drawer.open/close`, `shop:drawer:open`, `shop:drawer:close`
- Stany do zaprojektowania: zamknięty, otwarty (html.shop-drawer-open), odświeżanie (data-busy na korzeniu), pusty koszyk, puste ulubione, z produktami, produkt niedostępny, próg darmowej dostawy, telefon

#### FAQ (`faq`) — wymagany od etapu 3

- Plik: `sections/main-faq.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `faq (title, intro, count, topics[title, questions])`
- Akcje: `data-shop-faq-search`, `data-shop-faq-topic`, `data-shop-faq-expand`, `data-shop-faq-reset`
- Stany do zaprojektowania: lista, wyszukiwanie, brak wyników, telefon

#### Strona kontaktu (`contact-page`) — wymagany od etapu 3

- Plik: `snippets/shop-contact-page.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `contact (title, intro, channels, hours, response_time, address)`, `entry`
- Stany do zaprojektowania: z formularzem, bez formularza

#### Notka promocji (`promo-note`) — wymagany od etapu 3

- Plik: `snippets/shop-promo-note.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `product.promotion`
- Akcje: `data-shop-countdown`
- Stany do zaprojektowania: trwa, kończy się

#### Kod rabatowy w koszyku (`discount-code`) — wymagany od etapu 3

- Plik: `snippets/shop-discount-code.liquid` oraz `snippets/shop-discount-row.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `cart.discount`
- Akcje: `data-shop-discount-input`, `data-shop-discount-apply`, `data-shop-discount-remove`
- Stany do zaprojektowania: pusty, zastosowany, błędny kod

#### Oznaczenie „wyprzedane” (`sold-out`) — wymagany od etapu 3

- Plik: `snippets/shop-sold-out.liquid` albo `snippets/product-card.liquid#product.sold_out`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `product.sold_out`
- Akcje: `data-shop-sold-out`

#### Wybór wariantu (`variant-picker`) — wymagany od etapu 3

- Plik: `snippets/shop-variant-picker.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `product.options`, `product.variants`, `product.selected_variant_id`
- Akcje: `data-shop-variants`, `data-shop-option`, `data-shop-variant`, `select[name="variant"]`, `data-shop-variant-price`, `data-shop-variant-omnibus`
- Stany do zaprojektowania: nic nie wybrano, wybrano, brak kombinacji, niedostępny

#### Premiera (odliczanie i zamknięta sprzedaż) (`release`) — wymagany od etapu 3

- Plik: `snippets/shop-release-badge.liquid` oraz `snippets/shop-release-open.liquid` oraz `snippets/shop-release-close.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `product.release`
- Akcje: `data-shop-countdown`
- Stany do zaprojektowania: przed premierą, w sprzedaży, zakończona

#### Blog: lista, karta wpisu, artykuł (`blog`) — wymagany od etapu 3

- Plik: `snippets/shop-blog-list.liquid` oraz `snippets/shop-post-card.liquid` oraz `snippets/shop-article.liquid` oraz `snippets/shop-blog-filters.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `blog.posts`, `blog.categories`, `entry (artykuł)`, `post (argument karty)`
- Stany do zaprojektowania: lista, kategoria, pusty, artykuł

#### Przycisk „Zaloguj przez Google” (`google-button`) — wymagany od etapu 3

- Plik: `snippets/shop-google-button.liquid`
- Bez pliku w szablonie: wygląd wspólny z `templates/_shared`
- Dane: `auth.google`

### Warstwa B

#### Checkout, potwierdzenie zamówienia, konto klienta (`checkout`) — platforma — wymagany od etapu 4

- Plik: `sections/main-checkout.liquid` oraz `sections/main-order.liquid` oraz `sections/main-account.liquid` oraz `sections/main-account-order.liquid`
- Źródło: wspólne pliki platformy w `templates/_shared`; motyw nie zastępuje ich drugim widokiem. własność platformy; cztery wspólne sekcje używają tokenów sklepu i tego samego runtime
- Dane: `template.json → brand (logo, kolory, fonty, zaokrąglenia)`, `checkout.requires_shipping`, `checkout.shipping_methods`, `checkout.payment_methods`, `cart.checkout_ready`
- Akcje: `data-shop-checkout`
- Stany do zaprojektowania: koszyk fizyczny/mieszany, koszyk cyfrowy, brak dostępnej metody, niedostępny produkt

#### Telefon z krajem, punkty odbioru (`phone-pickup`) — platforma — wymagany od etapu 4

- Plik: `sections/main-checkout.liquid#type="tel"` oraz `snippets/shop-checkout-shipping-options.liquid#data-shop-pickup`
- Źródło: wspólne pliki platformy w `templates/_shared`; motyw nie zastępuje ich drugim widokiem. wspólny checkout; interakcje obsługuje runtime
- Akcje: `data-shop-pickup`, `type="tel"`
- Stany do zaprojektowania: adres, telefon, punkt odbioru

### Warstwa C

#### Baner zgody na cookies (`consent`) — przechodzi do platformy

- Plik: `snippets/consent.liquid`
- Bez pliku w szablonie: rysuje silnik (treść i zachowanie wspólne (RODO), znaczniki daje silnik; wygląd: shared.css z tokenów + reguły .shop-consent w styles.css szablonu)
- Dane: `tokeny szablonu (--c-page, --c-text, --c-muted, --c-line, --c-primary, --c-surface)`
- Akcje: `Shop.consent.open()`, `Shop.consent.get()`, `data-shop-cookie-settings`, `klasy .shop-consent__*`
- Stany do zaprojektowania: pierwsza wizyta, ustawienia (przełączniki), przycisk „Cookies” po wyborze, telefon

