# Części wspólne

Ten folder zawiera snippety używane przez wszystkie szablony v2 (notka promocji pod ceną, premiera na karcie produktu, kod rabatowy, logowanie przez Google, loga kurierów i operatorów płatności), arkusz `shared.css` z ich wyglądem oraz loga w `brands/`.

- **Sekcje kampanii są w szablonach.** Odliczanie do premiery, baner kampanii i pasek darmowej dostawy ma każdy szablon w swoim `sections/` (`countdown`, `campaign-banner`, `free-shipping-bar`). Każdy ma własny układ, czcionki i teksty domyślne. Wspólne są tylko:
  - typ sekcji i identyfikatory ustawień — przy zmianie szablonu sekcja zostaje, a jej treść się przenosi;
  - dane z panelu — premiera produktu, promocja czasowa, próg darmowej dostawy (`"requires"` w schemacie).
- **`"shared": true` w schemacie.** Sekcję można dodać także do nagłówka i stopki.
- **Atrybuty dla skryptu sklepu.** Odliczanie: `data-shop-countdown` i `[data-unit="d|h|m|s"]`. Pasek dostawy: `data-shop-free-shipping`, `data-shop-free-shipping-text`, `data-shop-free-shipping-track`, `data-shop-free-shipping-fill`.
- **Dopasowanie snippetów.** Snippety biorą wygląd ze zmiennych CSS `--shop-*`. Szablon ustawia je w swoim CSS albo podmienia snippet plikiem o tej samej nazwie w swoim `snippets/`.
- **Nazwy snippetów.** Zaczynają się od `shop-`, żeby nie kolidowały ze snippetami szablonów.
- **Wybór wariantu.** `{% render 'shop-variant-picker', product: product %}` w formularzu `data-shop-add-form` pokazuje każdą opcję produktu jako przyciski z wartością (rozmiary, pojemności…) albo kółka kolorów (opcja typu „Kolory”). Skrypt sklepu wybiera wariant z zaznaczonych wartości, wpisuje go w pole `variant`, przekreśla wartości niedostępne z resztą wyboru i podmienia cenę: zawartość `template[data-shop-variant-price="{id}"]` trafia do `[data-shop-price]`, a `template[data-shop-variant-omnibus="{id}"]` do `[data-shop-omnibus]`. Bez wybranego wariantu dodanie do koszyka prosi o wybór (np. „Wybierz: Rozmiar.”).
- **Zestawy.** `{% render 'shop-bundle-items', product: product %}` za formularzem dodawania do koszyka pokazuje „W zestawie” z listą składników (`product.bundle`: ilość, nazwa, wariant, link do składnika, jeśli jest w sprzedaży). Dla zwykłych produktów nic nie rysuje.
- **Wyprzedane.** `{% render 'shop-sold-out', product: product %}` jako pierwszy element karty produktu pokazuje etykietę „Wyprzedane” (gdy `product.sold_out`: brak stanu, bez zamówień na brak, nie zapowiedziana premiera) i przygasza zdjęcie. Czy wyprzedane w ogóle są na listach (normalnie / na końcu / ukryte), ustawia sprzedawca w panelu.
- **Panel koszyka i ulubionych.** Silnik otwiera koszyk i ulubione w panelu wysuwanym z prawej (linki `/koszyk` i `/ulubione` w nagłówku, a także po dodaniu produktu do koszyka). Treść panelu to `shop-drawer` (parametry `kind` = `cart`/`favorites`, `cart`, `favorites`); szablon może dać własny fragment o tej nazwie. Sprzedawca wyłącza panel w ustawieniach nagłówka („Koszyk i ulubione” → „Osobna strona”).
