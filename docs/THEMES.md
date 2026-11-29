# Szablony sklepu — co jest szablonem i gdzie co leży

Od etapu 6 (2026-11-29) każdy sklep działa na jednym silniku: szablon to pakiet plików w `templates/<nazwa>/`
(sekcje Liquid, CSS, grafiki, `template.json`), renderowany na serwerze przez `frontend/apps/storefront/src/engine`.
Format pakietu opisuje [TEMPLATE_FORMAT.md](TEMPLATE_FORMAT.md).

## Szablony w ofercie

| Kod | Nazwa | Dla kogo |
|---|---|---|
| `BAWILOO` | Bawiloo | zabawki, dzieci, prezenty |
| `VELMIRA` | Velmira (domyślny dla nowych sklepów) | kosmetyki premium |
| `LULLORA` | Lullora | produkty dla maluszków |
| `NORDIVO` | Nordivo | meble i dom |

## Gdzie co leży

| Co | Gdzie |
|---|---|
| Wygląd: sekcje, strony, nagłówek, stopka, CSS, kolory | `templates/<nazwa>/` (pakiet szablonu) |
| Lista szablonów, kolory do galerii, kod domyślny | `backend/.../themes/ThemeRegistry.java` |
| Wybór szablonu przez sklep (szkic / opublikowany) | tabela `store_themes`: tylko `{"code": …}` (`Themes.java`) |
| Ustawienia sklepu w szablonie (sekcje, teksty, zdjęcia, paleta) | tabela `store_templates` (`TemplateDocs.java`), edytor w panelu |
| Grafiki wspólne (przykładowe produkty, kategorie, zrzuty do galerii) | `backend/src/main/resources/themes/<nazwa>/`, rejestr `ThemeAssets.java`, źródła w [THEME_ASSETS.md](THEME_ASSETS.md) |
| Przykładowe produkty szablonu | `ThemeSamples.java` (podgląd demo i przycisk „Dodaj przykładowe produkty”) |

## Grafiki szablonu: odnośnik zamiast kopii

- Zdjęcie w dokumencie sklepu to **identyfikator**: `asset:<plik>` (grafika z pakietu szablonu), `tpl:<szablon>/<nazwa>`
  (grafika wspólna z backendu) albo UUID zdjęcia z biblioteki sklepu.
- Przy wyborze szablonu nic nie jest kopiowane; podmiana na własne zdjęcie zmienia tylko identyfikator.
- `GET /api/v1/theme-assets/{szablon}/{plik}` jest publiczne, z długim cache; serwujemy tylko pliki z rejestru
  `ThemeAssets`, ścieżka nigdy nie jest budowana z danych wejściowych.

## Strony bez szablonu

Silnik sam pokazuje proste strony stanu (`engine/status-page.ts`, bez skryptów, `noindex`):
- sklep nieopublikowany: nazwa sklepu i „Sklep jest w przygotowaniu” (200);
- brak sklepu pod tym adresem: „Nie znaleziono sklepu” (404);
- brakujący plik: „Nie znaleziono strony” (404, po sprawdzeniu przekierowań sprzedawcy);
- backend niedostępny: „Sklep jest chwilowo niedostępny” (503).

Nieznana ścieżka w działającym sklepie dostaje stronę 404 z szablonu.

## Dlaczego szablon nie jest wgrywanym HTML/JS sprzedawcy

- **Bezpieczeństwo:** obcy skrypt działałby na stronie z koszykiem i logowaniem klientów. Szablony powstają w
  repozytorium: Liquid escapuje wszystko, linki przechodzą przez `safeLink`, CSP sklepu nie dopuszcza skryptów inline.
- **Prawdziwe dane:** sekcje korzystają z tych samych usług (produkty, koszyk, konto, zamówienie), bez atrap.
- **Testy:** każdy pakiet przechodzi testy silnika (`engine.spec.ts`: CSS, klasy, sekcje wspólne, strony).

## Historia

- 2026-11-27: wycofano presety Atelier, Róża, Volt, Bajka, Ostoja, Sprint, Tor, Kruszec.
- 2026-11-29 (etap 6):
  - usunięto stary silnik: strony Angular sklepu, ustawienia kolorów, fontów i sekcji motywu (`SectionRegistry`) oraz stary edytor;
  - usunięto szablon Véra wraz z grafikami i fontami;
  - migracja V32 zostawiła w `store_themes` tylko kod szablonu: Véra i wycofane szablony bez bliskiego odpowiednika przeszły na Velmirę, `TOYS` na Bawiloo, `HOME` na Nordivo;
  - teksty sklepu ze starego silnika (stary baner, pasek informacyjny) nie zostały przeniesione: nowy edytor ma własne sekcje.
