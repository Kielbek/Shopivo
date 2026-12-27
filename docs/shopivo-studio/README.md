# Shopivo Studio — projekt nowego silnika witryn

[Prototyp edytora](prototyp.html) działa lokalnie w przeglądarce. Zapisuje projekty w localStorage, a publikacja w prototypie nie zmienia witryny sklepu. Poniższy dokument opisuje projekt docelowy.

## Co zmieniamy

Nowy edytor, format zapisu układu, renderer witryny i usługa publikacji. Katalog, ceny, magazyn, zamówienia, konta i płatności pozostają źródłem danych. Zakres dotyczy wyglądu i zachowania witryny. Kreator rejestracji sklepu może zainicjować projekt na podstawie branży.

## Pierwsze 15 minut właściciela sklepu

1. Wybiera przykładowy sklep i widzi od razu własne produkty. Przy pustym katalogu włącza wyraźnie oznaczone przykłady, które nie trafiają do sprzedaży.
2. Ustawia znak marki, typografię i kolory. Widzi podgląd strony głównej, produktu i koszyka obok siebie. Każda zmiana pokazuje zasięg, np. „Wszystkie przyciski w sklepie”.
3. Wybiera na stronie zdjęcie lub tekst i zmienia go w miejscu. Zaznaczenie sekcji daje szybkie akcje przenieś, ukryj, powiel, zapisz do ponownego użycia. Pełne opcje otwiera dopiero na żądanie.
4. Wstawia kolekcję z katalogu. Określa sortowanie, limit, zachowanie po wyprzedaniu i komunikat dla pustej kolekcji. Produkt pokazuje rzeczywiste zdjęcie, cenę i dostępność.
5. Ogląda widok telefonu, zmienia kadr i kolejność sekcji dla tego widoku. Każde odstępstwo ma przycisk przywracający dziedziczenie. Tytuł, cena i link pozostają wspólne.
6. Sprawdza różnice względem sklepu na żywo, otwiera ostrzeżenia w kontekście i publikuje wybraną rewizję. Może przywrócić poprzedni wygląd bez cofania transakcji.

## Najważniejsza decyzja w edytorze produktu

Kliknięcie nazwy, zdjęcia czy ceny otwiera wybór zakresu. „Wygląd szablonu” zmienia sposób prezentacji z liczbą objętych produktów. „Dane produktu” otwiera właściwą kartę katalogu. „Wyjątek dla tego produktu” pozwala przypisać wariant szablonu. Zapis układu nigdy nie modyfikuje ceny. Przed zmianą wspólnego szablonu użytkownik przegląda produkty z wariantami, bez zdjęć, wyprzedane i z długimi nazwami.

## Model i granice

- Projekt ma wersję formatu, identyfikator motywu i wersję biblioteki komponentów. Zawiera tokeny stylu, strony, szablony zasobów, globalne części i lokalizacje. Dane sklepu są powiązane przez stabilne identyfikatory.
- Każdy blok ma stały identyfikator, typ, wersję, pola, dozwolone dzieci i ograniczenia. Rejestr definiuje walidację, dostępne ustawienia, renderowanie, migracje i przykład. Sekcja składa się z bloków. Wspólna sekcja ma powiązane wystąpienia i opcję odłączenia kopii.
- Układ korzysta z siatki, stosu i gotowych proporcji. Na małych ekranach nadpisywane są tylko wybrane właściwości. Wersje językowe przechowują treści i opisy alternatywne osobno od układu. Zmiana tekstu źródłowego oznacza tłumaczenia do sprawdzenia.
- Serwer renderuje HTML sklepu i podglądu tym samym kodem. Tylko podgląd otrzymuje identyfikatory do zaznaczania. Publiczna witryna nie ładuje kodu edytora. Obrazy mają rozmiary responsywne i zarezerwowaną przestrzeń. Podgląd szkicu wymaga krótkotrwałego dostępu ograniczonego do sklepu i rewizji, bez indeksowania i współdzielonego cache.
- Kasa, płatności i konta używają kontrolowanych komponentów z dozwolonymi ustawieniami wizualnymi. Edytor nie może usuwać obowiązkowych pól, zgód ani samodzielnie obliczać kwot.

## Zapis i publikacja

W sprawdzonym kliencie v2 zapis szkicu przekazuje wersję, wywołanie publikacji wysyła puste ciało. Nie przesądza to o zabezpieczeniach serwera. W nowej wersji publikacja powinna wskazywać dokładnie zweryfikowaną rewizję.

1. Zapis grupuje operacje edycyjne, przekazuje wersję bazową oraz identyfikator żądania. Konflikt w dwóch kartach daje wybór porównania lub zachowania kopii. Edycja offline pokazuje, że dane czekają na synchronizację.
2. Kontrola uruchamia się na konkretnej rewizji. Błędne odwołania, niedozwolone bloki oraz niesprawna ścieżka zakupu blokują publikację. Brak zdjęcia, kontrast, pusta kolekcja i brak tłumaczenia dają ostrzeżenia z odnośnikiem do pola. Obowiązkowa kolekcja w demonstracji jest wyłącznie przykładem reguły.
3. Serwer sprawdza uprawnienia i rewizję. Przy zmianie szkicu wymaga ponownego przeglądu. Gotowa wersja staje się publiczna przez atomową zmianę wskaźnika. Dziennik zapisuje wykonawcę, wersje i zakres. Powrót do poprzedniego wydania dotyczy wyłącznie wyglądu.

## Kolejność budowy i migracji

1. Przekrój od edycji do publikacji w sklepie testowym — nagłówek, baner, kolekcja, karta produktu i stopka. Weryfikacja rzeczywistych danych, szkicu, wersji telefonu, języków, dwóch kart edytora i przywracania.
2. Katalog, wyszukiwarka, koszyk i kontrolowane widoki zamówienia. Testy pełnej ścieżki zakupu w środowisku testowym. Następnie konto, blog, strony treściowe i pozostałe widoki.
3. Importer tylko do odczytu dla v2. Łączy domyślne strony motywu z nadpisaniami sklepu i zachowuje osobno szkic oraz wersję publiczną. Raportuje każdy nieobsługiwany blok. Zachowuje adresy, SEO, obrazy, tłumaczenia i analitykę. Brak odpowiednika wymaga decyzji właściciela przed przełączeniem.
4. Porównanie widoków 360, 768 i 1440 px, test klawiaturą, porównanie wydajności i potwierdzenie zgodności danych. Najpierw jeden sklep pilotażowy, potem kolejne. Powrót do v2 pozostaje możliwy do końca uzgodnionego okresu migracji. Stary kod można usunąć po sprawdzeniu kopii i potwierdzeniu, że nie obsługuje już żadnego sklepu.

## Granice demonstracji

Plik HTML jest samodzielnym prototypem jednej strony z lokalnym zapisem, przykładowymi zdjęciami i symulacją publikacji. Nie zapisuje danych w Shopivo. Nawigacja sklepu, link banera i koszyk są elementami wizualnymi. Wdrożenie wymaga weryfikacji modułów serwerowych i formatu danych na rzeczywistych motywach.
