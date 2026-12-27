# Redesign sklepów

Baza 0a6d35c. W katalogu roboczym nie było niedokończonych zmian. Commit eeb7a776a8cad9a5c03497febb16bfcfa6515536 z codex/szablony-menu-newsletter-eeb7a7 włączony przez cherry-pick 50a8e58. Kolejność jest obowiązująca. Puste pole oznacza, że etap wymaga dalszej pracy, w tym weryfikacji.

| Etap | AutoMoto | District | Velmira | Nordivo | Lullora | Bawiloo |
|---|---|---|---|---|---|---|
| Kierunek i grafiki | w toku | | | | | |
| index, nawigacja, wyszukiwarka, kolekcje, korzyści, promocje, opinie, blog, FAQ, newsletter, stopka | | | | | | |
| catalog, podkategorie, filtry, sortowanie, paginacja, brak wyników | | | | | | |
| product, galeria, zoom, warianty, Omnibus, dostawa, opinie, rekomendacje, premiery, powiadomienia | | | | | | |
| cart, favorites, panele boczne, puste stany, ilości, kupony, karty, darmowa dostawa | | | | | | |
| checkout, adresy, faktura, wysyłka, odbiór, płatność, order, statusy | | | | | | |
| auth, rejestracja, potwierdzenie, reset, nowe hasło, Google | | | | | | |
| account, profil, hasło, adresy, historia, account_order, zwroty, reklamacje, opinie, punkty | | | | | | |
| blog, kategorie, wpis, faq, kontakt, o nas, page, prawo, newsletter, review, not_found | | | | | | |
| Stany puste, błędy, długie nazwy, dużo danych, klawiatura i dotyk | | | | | | |
| Studio, szkic i publikacja, menu, SEO, waluty, języki, wyłączone funkcje | | | | | | |
| Testy UI, pełny zakup, frontend, backend, zrzuty przed i po | | | | | | |
| Commit ukończonego szablonu | | | | | | |

Szerokości dla każdego widoku w px: 1920, 1536, 1440, 1366, 1280, 1024, 820, 768, 430, 390, 375, 360, 320. Test samego renderowania nie zamyka testów interakcji.

## AutoMoto

Przejrzano publiczne karty Prestige, Impact, Dawn, Pipeline, Warehouse i Impulse, strony AUTODOC PL i FCP Euro. Kierunek: szybkie dotarcie do części przez wyszukiwarkę i kategorie, wyraźne ceny oraz autorska fotografia warsztatu. Nie obiecujemy dopasowania do VIN bez danych katalogowych.

### Pierwszy przegląd

- [x] Sprawdzono gałęzie i lokalne zmiany, włączono wcześniejsze menu i ilustracje.
- [x] Zapisano punkt odniesienia w /workspace/AutoMoto/przed (30 adresów, wszystkie 13 szerokości, 120 pełnych PNG przy 1440, 820, 390 i 320 px). Użyto rzeczywistego routera Express i Liquid z lokalnymi odpowiedziami testowymi. Adresy bez tokenu testują stan brakującego linku.
- [x] Dodano zdjęcie warsztatowe WebP 640, 960 i 1536 px, edycję zdjęcia, opisu i przycisku w Studio oraz własne logo nagłówka. Zachowano identyfikator district dla zapisanych dokumentów AutoMoto.
- [x] Poprawiono zgodność konstruktora PublicCategory dla danych demo po eeb7a77. Kategorie bez produktów są oznaczane również w danych przykładowych.
- [ ] Sprawdzić nowy układ na produkcyjnym dokumencie sklepu, w szczególności zakładki kolekcji, brak zdjęć i menu.
- [ ] Zweryfikować operacje na danych w lokalnym stosie. Nie zaliczać testów na atrapach jako zakupów.
