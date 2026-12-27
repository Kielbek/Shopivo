# Polecanie produktów

Moduł `recommendations` układa produkty na podstawie danych samego sklepu: zamówień, opinii, stanów i ruchów magazynowych oraz kategorii. Nie korzysta z usług zewnętrznych ani z danych osobowych, nie wymaga też zgody na cookies.

## Gotowe listy — `GET /api/v1/storefront/collections/{źródło}`

| Źródło | Algorytm | Uzupełnianie |
|---|---|---|
| `bestsellery` | Sztuki z niezanulowanych zamówień z 60 dni. Każda sprzedaż ma wagę 0,5^(wiek w dniach / 7), więc waga spada o połowę co tydzień. | nowościami (sklep bez historii też ma listę) |
| `promocje` | Największa obniżka w %: (cena przed obniżką − cena) / cena przed obniżką. | nie — lista zawiera tylko prawdziwe promocje |
| `koncowki` | 1–3 sztuki na stanie, bez sprzedaży „na zamówienie”; najpierw te, które ostatnio się sprzedawały. | nie |
| `nowosci` | Data publikacji. | — |
| `najlepiej-oceniane` | Średnia bayesowska zatwierdzonych opinii: (3 × średnia sklepu + suma ocen) / (3 + liczba opinii). Pojedyncza ocena 5★ nie wygrywa z wieloma ocenami 4,8★. | nowościami |
| `wracaja` | Stan wzrósł z 0 do > 0 w ostatnich 14 dniach (przyjęcie, zwrot, korekta). | nie |

`?kategoria=slug` zawęża każdą listę do kategorii razem z podkategoriami.

## Przy produkcie i w koszyku

- **`/products/{slug}/bought-together`** — dla każdego produktu B:
  - liczymy wspólne koszyki z produktem A z 365 dni (bez anulowanych zamówień);
  - wynik = wspólne koszyki / √(wszystkie zamówienia z B), żeby bestseller sklepu nie trafiał wszędzie;
  - zwracamy **tylko prawdziwe pary**, więc nagłówek „Często kupowane razem” jest zgodny z prawdą.
- **`/products/{slug}/similar`** — kolejność:
  1. wspólne kategorie;
  2. cena w granicach ±30%;
  3. bliższa cena;
  4. ta sama marka.
- **`/recommendations/cart?ids=…&brakuje=…`** — źródła podpowiedzi:
  - produkty kupowane razem z zawartością koszyka (waga ×2);
  - produkty z tych samych kategorii;
  - bestsellery.

  Najpierw idą produkty w cenie od brakującej kwoty do 1,5× tej kwoty, ułożone od najbliższej ceny. Witryna obiecuje „darmową dostawę” tylko wtedy, gdy pierwszy produkt naprawdę domyka próg.

## Zasady

- Wszystkie listy zawierają wyłącznie produkty aktywne i dostępne. Ceny i dostępność są zawsze aktualne, bo pochodzą z katalogu.
- Rankingi (listy id) są trzymane w pamięci podręcznej przez 2 minuty na sklep. Nowe lub anulowane zamówienie czyści je od razu.
- Pustych list nie zapamiętujemy: w nowym sklepie (albo pustej kategorii) pierwsze produkty, np. dodane przykłady, pojawiają się od razu. Inne zmiany katalogu widać najpóźniej po 2 minutach.
- Odpowiedzi HTTP mają `Cache-Control: max-age=60`, a podgląd sklepu ma `no-store`.
- Indeksy dla tych zapytań dodaje migracja `V23__recommendation_indexes.sql`.

## Gdzie to widać

- **Edytor wyglądu, sekcja „Produkty”, opcja „Jakie produkty”:** bestsellery, promocje (największe obniżki), ostatnie sztuki, najlepiej oceniane, wróciły do sprzedaży.
  - Filtry kategorii w sekcji zawężają ranking, np. do „bestsellerów w Pluszakach”.
  - Bawiloo używa bestsellerów w sekcji „Małe figurki”.
- **Strona produktu:** „Często kupowane razem” oraz „Może Ci się spodobać”, bez powtórzeń między tymi sekcjami.
- **Boczny koszyk:** „Dodaj do zamówienia” z przyciskiem „+ Dodaj”. Produkt bez wariantów trafia do koszyka od razu; przy rozmiarach otwiera się strona produktu.
- **Strona koszyka:** rząd „Dodaj do zamówienia”.

## Wpływ sprzedawcy (panel → produkt → „Polecane produkty”)

- **Produkty powiązane** (do 8, w kolejności wyboru; tabela `product_related`): idą jako pierwsze w „Może Ci się spodobać” (`/similar`) i w podpowiedziach koszyka. Mogą być z innej kategorii. Nieaktywne lub niedostępne nie są pokazywane.
- **„Nie polecaj tego produktu”** (tabela `recommendation_exclusions`): produkt znika ze wszystkich automatycznych list (gotowe listy, kupowane razem, podobne, koszyk). Ręczny wybór sprzedawcy ma pierwszeństwo przed wykluczeniem. Sama strona produktu działa normalnie.
- „Często kupowane razem” zostaje wyłącznie z zamówień, żeby nagłówek mówił prawdę.
- Zmiana czyści pamięć podręczną list sklepu od razu. API: `GET/PUT /api/v1/tenants/{t}/products/{id}/recommendations` (odczyt PRODUCTS_READ, zapis PRODUCTS_WRITE, wpis w historii zmian).

## Sprzedaż z poleceń (Statystyki → Produkty)

Liczymy pozycje zamówień, które klient dodał do koszyka z polecenia:

- `SIMILAR`: „Podobne produkty” na stronie produktu;
- `TOGETHER`: „Często kupowane razem”;
- `CART`: „Pasuje do Twojego koszyka” (strona koszyka i wysuwany koszyk).
- `FOR_YOU`: sekcja szablonu z listą „Dla Ciebie”;
- `RECENT`: sekcja szablonu z listą „Ostatnio oglądane”.

  Silnik oznacza sekcję atrybutem `data-shop-rec` tylko wtedy, gdy wszystkie jej listy produktów mają to samo źródło i nie mają produktów wybranych ręcznie. W edytorze sekcji nie oznacza. Źródła dopuszcza V87.

Jak to działa:

- **Silnik sklepu** dodaje do `shop-config` mapę `recs` (slug → źródło) polecanych produktów na stronie produktu. Snippet `shop-cart-suggestions` ma atrybut `data-shop-rec` (`CART`, a w „Często kupowane razem” `TOGETHER`).
- **`shop.js`:**
  - „Dodaj” w poleceniu wysyła `source` od razu w `POST /cart/items`;
  - kliknięcie w polecany produkt zapisuje źródło w `sessionStorage` (`shopivo.recs`, najwyżej 20). „Dodaj do koszyka” na stronie tego produktu wysyła je wtedy w tej samej wizycie.
  - Nic nie trafia do cookies ani do zewnętrznych usług.
- **Backend:**
  - `cart_items.source` (V84) zachowuje pierwsze źródło pozycji (ponowne dodanie bez źródła go nie kasuje);
  - przy złożeniu zamówienia źródło przechodzi do `order_items.source`; odzyskany porzucony koszyk też je zachowuje;
  - `StorefrontCheckoutController` przyjmuje tylko `SIMILAR|TOGETHER|CART` (inne → 400).
- **Raport:** `GET /analytics/products` zwraca `recommended`:
  - zamówienia, sztuki i przychód (po rabatach na pozycji, bez dostawy, bez anulowanych) oraz podział na źródła;
  - panel pokazuje go z udziałem w przychodzie z produktów i porównaniem z poprzednim okresem.
- **Zakres:** liczymy od wdrożenia V84; wcześniejsze zamówienia nie mają źródła.

### Wyświetlenia, kliknięcia i CTR

- **Wyświetlenie:** blok polecenia jest co najmniej w połowie widoczny na ekranie klienta.
  - Liczymy go raz na rodzaj polecenia i stronę.
  - Na stronie produktu blok rozpoznajemy po linkach z mapy `recs`, a w koszyku i sekcjach „Dla Ciebie” / „Ostatnio oglądane” po `data-shop-rec`.
  - Wrapper sekcji ma `display: contents`, więc obserwujemy karty produktów w środku.
  - Bloki dodane później (wysuwany koszyk, odświeżone sekcje) wyłapuje `MutationObserver`.
- **Kliknięcie:** przejście do polecanego produktu albo jego „Dodaj”.
- **Wysyłanie:** `shop.js` wysyła zdarzenia tym samym beaconem co licznik wizyt (`POST /storefront/visits`, `event` = `rec_view` / `rec_click`, `rec` = rodzaj).
  - Obowiązują te same zasady co przy wizytach: boty, podgląd, edytor i demo są pomijane, limit to 120 zdarzeń na minutę z adresu.
- **Zapis:** tabela `store_rec_stats` (V86) przechowuje tylko liczniki na sklep, dzień i rodzaj polecenia. Nie ma w niej odwiedzającego, adresu ani produktu. Dane są usuwane po 25 miesiącach, jak inne statystyki ruchu.
- **Raport:** `recommended` ma `views` i `clicks`, łącznie i dla każdego rodzaju.
  - Panel pokazuje CTR (kliknięcia / wyświetlenia) w kafelku i w tabeli.
  - Rodzaj z wyświetleniami, ale bez sprzedaży, też jest w tabeli.

## „Dla Ciebie” — `GET /api/v1/storefront/recommendations/for-you?ids=…&viewed=…`

- **Sygnały** to wyłącznie identyfikatory produktów z przeglądarki klienta. Serwer ich nie zapisuje i nie łączy z osobą.
  - `ids` (najwyżej 30): koszyk i ulubione. Waga każdego produktu to 1.
  - `viewed` (najwyżej 20): ostatnio oglądane, od najnowszego. Waga to 0,6 × 0,85^pozycja, więc starsze oglądanie liczy się coraz mniej.
- **Wynik produktu** to suma wag sygnałów, z którymi się łączy:
  - kupowany razem z nimi w zamówieniach z ostatnich 365 dni: × 2;
  - wspólna kategoria: × 0,5;
  - ta sama marka: × 0,3.

  Na początku listy są produkty powiązane ręcznie z koszykiem, ulubionymi i ostatnio oglądanym produktem. Produkty wykluczone z poleceń i niedostępne są pomijane.
- **Kolejność i uzupełnianie:** produkty z koszyka i ulubionych nigdy się nie pokazują. Brakujące miejsca uzupełniają bestsellery. Same oglądane produkty trafiają dopiero na koniec, gdy w małym sklepie zabraknie innych. Bez żadnych sygnałów lista to bestsellery.
- **Ostatnio oglądane zapisuje `shop.js`:**
  - na stronie produktu dopisuje jego id do cookie `shopivo_seen` (najwyżej 20, od najnowszego, 90 dni, `SameSite=Lax`);
  - nie robi tego w edytorze, podglądzie sklepu ani demo szablonu.

  SSR czyta to cookie razem z `shopivo_fav` i koszykiem. Na stronie produktu ten produkt jest najświeższym oglądanym, także przy pierwszej wizycie. Strony są `private`, więc spersonalizowana lista nie trafia do wspólnego cache. Cookie jest opisane w banerze cookies wśród niezbędnych („Koszyk, ulubione i ostatnio oglądane produkty…”), bo działa wyłącznie po stronie sklepu i nie jest przekazywane dalej.
- **Gdzie to widać:** w sekcji z listą produktów wystarczy wybrać źródło „Dla Ciebie” w edytorze szablonu.

## „Ostatnio oglądane” — źródło listy `recently_viewed`

- Każda sekcja szablonu z listą produktów może mieć źródło „Ostatnio oglądane”. Ustawia się je w edytorze szablonu.
- Lista to produkty z cookie `shopivo_seen`, od najnowszego, w liczbie ustawionej w sekcji. SSR pobiera je przez `GET /storefront/product-cards?ids=…`. Na stronie produktu bieżący produkt jest pomijany.
- Jeśli klient jeszcze nic nie oglądał, sekcja się nie wyświetla. Dotyczy to sekcji, w której wszystkie listy produktów mają to źródło i nie mają produktów wybranych ręcznie.
- W edytorze szablonu sekcja zawsze jest widoczna. Bez historii pokazuje najnowsze produkty, żeby było widać jej wygląd.
- Serwer niczego nie zapisuje. Lista powstaje wyłącznie z cookie w przeglądarce klienta.

