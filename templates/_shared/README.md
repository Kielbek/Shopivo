# Części wspólne

Ten folder zawiera snippety używane przez wszystkie szablony v2 (notka promocji pod ceną, premiera na karcie produktu, kod rabatowy, logowanie przez Google, loga kurierów i operatorów płatności), arkusz `shared.css` z ich wyglądem oraz loga w `brands/`.

- **Sekcje kampanii są w szablonach.** Odliczanie do premiery, baner kampanii i pasek darmowej dostawy ma każdy szablon w swoim `sections/` (`countdown`, `campaign-banner`, `free-shipping-bar`). Każdy ma własny układ, czcionki i teksty domyślne. Wspólne są tylko:
  - typ sekcji i identyfikatory ustawień — przy zmianie szablonu sekcja zostaje, a jej treść się przenosi;
  - dane z panelu — premiera produktu, promocja czasowa, próg darmowej dostawy (`"requires"` w schemacie).
- **`"shared": true` w schemacie.** Sekcję można dodać także do nagłówka i stopki.
- **Atrybuty dla skryptu sklepu.** Odliczanie: `data-shop-countdown` i `[data-unit="d|h|m|s"]`. Pasek dostawy: `data-shop-free-shipping`, `data-shop-free-shipping-text`, `data-shop-free-shipping-track`, `data-shop-free-shipping-fill`.
- **Dopasowanie snippetów.** Snippety biorą wygląd ze zmiennych CSS `--shop-*`. Szablon ustawia je w swoim CSS albo podmienia snippet plikiem o tej samej nazwie w swoim `snippets/`.
- **Nazwy snippetów.** Zaczynają się od `shop-`, żeby nie kolidowały ze snippetami szablonów.
