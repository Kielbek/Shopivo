package pl.shopivo.themes;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Service;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.CatalogViews;
import pl.shopivo.catalog.Categories;
import pl.shopivo.catalog.ProductStatus;
import pl.shopivo.catalog.ProductType;
import pl.shopivo.catalog.Products;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Example products of a template. They are shown only in the merchant's preview (editor, "Podgląd") while the store
 * has no products of its own — never to customers. On the merchant's explicit request they can be added to the store
 * as ordinary products (with copies of the photos in the store's media), to edit or delete like any other.
 */
@Service
public class ThemeSamples {

    /** One example product; {@code image} is a template image reference ({@link ThemeAssets}). */
    public record Sample(String name, String category, long priceMinor, Long compareAtMinor, List<String> sizes, String image, String description) {
        public List<String> gallery() {
            return "tpl:lunea/p-1".equals(image)
                    ? List.of(image, "tpl:lunea/p-9", "tpl:lunea/p-10", "tpl:lunea/p-11", "tpl:lunea/p-12")
                    : List.of(image);
        }
    }

    /** A template's category with its picture (given to the category when example products are added). */
    public record SampleCategory(String name, String image) {
    }

    /** Preview-only category tile: name and picture URL. */
    public record SampleCategoryCard(String name, String imageUrl) {
    }

    /** Categories of each template, in display order. Pictures are template images ({@link ThemeAssets}). */
    public static final Map<String, List<SampleCategory>> CATEGORIES = Map.ofEntries(
            Map.entry("LUNEA", List.of(new SampleCategory("Figi", "tpl:lunea/p-1"), new SampleCategory("Bokserki", "tpl:lunea/p-2"), new SampleCategory("Topy", "tpl:lunea/p-3"), new SampleCategory("Odzież domowa", "tpl:lunea/p-4"), new SampleCategory("Body", "tpl:lunea/p-8"))),
            Map.entry("MAISON", List.of(new SampleCategory("Płaszcze", "tpl:maison/p-1"), new SampleCategory("Kurtki", "tpl:maison/p-2"), new SampleCategory("Koszule", "tpl:maison/p-3"), new SampleCategory("Dzianiny", "tpl:maison/p-4"))),
            Map.entry("VERRA", List.of(new SampleCategory("Odzież", "tpl:verra/p-1"))),
            Map.entry("BAWILOO", List.of(new SampleCategory("Pluszaki", "tpl:bawiloo/cat-pluszaki"),
                    new SampleCategory("Zabawa na dworze", "tpl:bawiloo/cat-outdoor"),
                    new SampleCategory("Do kąpieli", "tpl:bawiloo/cat-kapiel"),
                    new SampleCategory("Plastyka i rękodzieło", "tpl:bawiloo/cat-plastyczne"),
                    new SampleCategory("Figurki", "tpl:bawiloo/cat-figurki"),
                    new SampleCategory("Puzzle i łamigłówki", "tpl:bawiloo/cat-ukladanki"))),
            Map.entry("VELMIRA", List.of(new SampleCategory("Nawilżanie", "tpl:velmira/cat-nawilzenie"),
                    new SampleCategory("Oczyszczanie", "tpl:velmira/cat-oczyszczanie"),
                    new SampleCategory("Glow", "tpl:velmira/cat-glow"),
                    new SampleCategory("Zestawy", "tpl:velmira/cat-zestawy"),
                    new SampleCategory("Ochrona SPF", "tpl:velmira/cat-spf"))),
            Map.entry("LULLORA", List.of(new SampleCategory("Pielęgnacja", "tpl:lullora/p-cream"), new SampleCategory("Higiena", "tpl:lullora/p-wipes"),
                    new SampleCategory("Karmienie", "tpl:lullora/p-bowl"), new SampleCategory("Zabawki", "tpl:lullora/p-bunny"),
                    new SampleCategory("Kąpiel", "tpl:lullora/p-shampoo"))),
            Map.entry("DISTRICTSTUDIO", List.of(new SampleCategory("Kurtki", "tpl:district/p-1"), new SampleCategory("Bluzy", "tpl:district/p-5"),
                    new SampleCategory("T-shirty", "tpl:district/p-7"), new SampleCategory("Spodnie", "tpl:district/p-9"),
                    new SampleCategory("Czapki", "tpl:district/p-11"), new SampleCategory("Akcesoria", "tpl:district/p-12"))),
            Map.entry("RYTM", List.of(new SampleCategory("Odżywki", "tpl:rytm/p-1"))),
            Map.entry("BABEL", List.of(new SampleCategory("Lemoniady", "tpl:babel/p-1"))),
            Map.entry("FALA", List.of(
                    new SampleCategory("Espresso", "tpl:fala/p-1"),
                    new SampleCategory("Na przelew", "tpl:fala/p-3"),
                    new SampleCategory("Ceramika", "tpl:fala/p-5"),
                    new SampleCategory("Akcesoria", "tpl:fala/p-7"))),
            Map.entry("VOLTO", List.of(
                    new SampleCategory("Smartfony", "tpl:volto/p-1"),
                    new SampleCategory("Laptopy", "tpl:volto/p-2"),
                    new SampleCategory("Słuchawki", "tpl:volto/p-3"),
                    new SampleCategory("Tablety", "tpl:volto/p-4"),
                    new SampleCategory("Gaming", "tpl:volto/p-5"),
                    new SampleCategory("Aparaty", "tpl:volto/p-6"),
                    new SampleCategory("Smartwatche", "tpl:volto/p-7"),
                    new SampleCategory("Audio", "tpl:volto/p-8"))),
            Map.entry("AUTOMOTO", List.of(new SampleCategory("Oleje i płyny", "tpl:automoto/p-1"), new SampleCategory("Filtry", "tpl:automoto/p-2"),
                    new SampleCategory("Hamulce", "tpl:automoto/p-4"), new SampleCategory("Wycieraczki", "tpl:automoto/p-6"),
                    new SampleCategory("Elektryka", "tpl:automoto/p-7"), new SampleCategory("Warsztat", "tpl:automoto/p-9"),
                    new SampleCategory("Oświetlenie", "tpl:automoto/p-12"))),
            Map.entry("NORDIVO", List.of(new SampleCategory("Fotele", "tpl:nordivo/p-fotel-chester"), new SampleCategory("Stoły i stoliki", "tpl:nordivo/p-stolik-orbit"),
                    new SampleCategory("Komody i regały", "tpl:nordivo/p-komoda-rustic"), new SampleCategory("Sypialnia", "tpl:nordivo/p-lozko-aurora"),
                    new SampleCategory("Krzesła", "tpl:nordivo/p-krzeslo-maple"), new SampleCategory("Biurka", "tpl:nordivo/p-biurko-elmo"),
                    new SampleCategory("Zestawy", "tpl:nordivo/p-zestaw-salon"))));

    /**
     * Demo catalogue used by each template: several templates can share one (e.g. all fashion templates show the same
     * clothes). The catalogue is keyed by the template that owns its pictures.
     */
    public static final Map<String, String> CATALOG_OF = Map.ofEntries(
            Map.entry("LUNEA", "LUNEA"),
            Map.entry("MAISON", "MAISON"),
            Map.entry("VERRA", "VERRA"),
            Map.entry("BAWILOO", "BAWILOO"),
            Map.entry("VELMIRA", "VELMIRA"),
            Map.entry("LULLORA", "LULLORA"),
            Map.entry("NORDIVO", "NORDIVO"),
            Map.entry("DISTRICTSTUDIO", "DISTRICTSTUDIO"),
            Map.entry("RYTM", "RYTM"),
            Map.entry("BABEL", "BABEL"),
            Map.entry("FALA", "FALA"),
            Map.entry("VOLTO", "VOLTO"),
            Map.entry("AUTOMOTO", "AUTOMOTO"));

    /** Example products shown in a template's demo (its catalogue). */
    public static List<Sample> productsFor(String template) {
        return SAMPLES.getOrDefault(CATALOG_OF.getOrDefault(template, template), List.of());
    }

    /** Example categories shown in a template's demo (its catalogue). */
    public static List<SampleCategory> categoriesFor(String template) {
        return CATEGORIES.getOrDefault(CATALOG_OF.getOrDefault(template, template), List.of());
    }

    /** Category tiles per template code, for the preview of a store without categories. */
    public static Map<String, List<SampleCategoryCard>> categoryCards() {
        Map<String, List<SampleCategoryCard>> out = new HashMap<>();
        CATEGORIES.forEach((code, list) -> out.put(code, list.stream().map(c -> new SampleCategoryCard(c.name(),
                ThemeAssets.find(c.image()).map(a -> a.urls().get("w400")).orElse(null))).toList()));
        return out;
    }

    /** What the storefront preview shows: shaped like a product card, priced in PLN. */
    public record SampleCard(String name, String category, long priceMinor, Long compareAtMinor, String imageUrl) {
    }

    private static final String DESC = "Przykładowy produkt szablonu — zmień nazwę, opis, cenę i zdjęcia albo usuń go.";

    public static final Map<String, List<Sample>> SAMPLES = Map.ofEntries(
            Map.entry("LUNEA", List.of(
                    new Sample("Figi z wysokim stanem", "Figi", 6900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-1", "Lawendowe figi z szerokim pasem."),
                    new Sample("Bokserki Szałwia", "Bokserki", 7900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-2", "Bawełniane bokserki w kolorze szałwii."),
                    new Sample("Top bez fiszbin", "Topy", 9900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-3", "Miękki czarny top."),
                    new Sample("Komplet Śmietanka", "Odzież domowa", 19900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-4", "Koszulka i krótkie spodenki."),
                    new Sample("Top Błękit", "Topy", 8900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-5", "Jasnoniebieski top na ramiączkach."),
                    new Sample("Piżama Róża", "Odzież domowa", 16900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-6", "Dwuczęściowa piżama w kolorze różu."),
                    new Sample("Bokserki Noc", "Bokserki", 7900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-7", "Czarne bokserki."),
                    new Sample("Body Karmel", "Body", 14900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:lunea/p-8", "Body w odcieniu karmelu."))),
            Map.entry("MAISON", List.of(
                    new Sample("Płaszcz z wełny", "Płaszcze", 89900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-1", "Luźny płaszcz z szerokimi klapami."),
                    new Sample("Kurtka z kołnierzem", "Kurtki", 64900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-2", "Krótka kurtka w odcieniu grafitu."),
                    new Sample("Jedwabna koszula", "Koszule", 42900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-3", "Swobodna koszula w kolorze kości słoniowej."),
                    new Sample("Sweter z merynosów", "Dzianiny", 34900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-4", "Lekka dzianina z okrągłym dekoltem."),
                    new Sample("Kardigan z kaszmiru", "Dzianiny", 54900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-5", "Prążkowany kardigan z dekoltem w serek."),
                    new Sample("Koszula Oxford", "Koszule", 25900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-6", "Błękitna koszula z bawełny z kieszenią na piersi."),
                    new Sample("Kurtka z zamszu", "Kurtki", 79900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-7", "Krótka piaskowa kurtka zapinana na suwak."),
                    new Sample("Płaszcz dwurzędowy", "Płaszcze", 99900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:maison/p-8", "Długi karmelowy płaszcz z kontrastowymi guzikami."))),
            Map.entry("VERRA", List.of(
                    new Sample("Legginsy Forma", "Odzież", 19900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:verra/p-1", "Czarne legginsy z wysokim stanem."),
                    new Sample("Top Line", "Odzież", 12900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:verra/p-2", "Dopasowany top treningowy bez rękawów."),
                    new Sample("Koszulka Core", "Odzież", 11900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:verra/p-3", "Krótka koszulka z okrągłym dekoltem."),
                    new Sample("Bluza Flow", "Odzież", 23900, null, List.of("XS", "S", "M", "L", "XL"), "tpl:verra/p-4", "Dopasowana bluza z zamkiem."))),
            Map.entry("BAWILOO", List.of(
            toy("Pingwin Lotek", "Figurki", 1799, 2299L, "p-pingwin-lotek"),
            toy("Kotka Kokardka", "Figurki", 1499, 1979L, "p-kotka-kokardka"),
            toy("Dinozaur Gucio", "Figurki", 1799, 2399L, "p-dinozaur-gucio"),
            toy("Piesek Bosman", "Figurki", 1399, 1899L, "p-piesek-bosman"),
            toy("Robot Bolek", "Figurki", 1699, 2299L, "p-robot-bolek"),
            toy("Jednorożec Iskierka", "Figurki", 1979, null, "p-jednorozec-iskierka"),
            toy("Króliczek Miętus", "Pluszaki", 1999, 2499L, "p-maskotka-krolik"),
            toy("Miś Morelek", "Pluszaki", 2999, 3999L, "p-maskotka-mis"),
            toy("Lisek Rudek", "Pluszaki", 2499, 3299L, "p-maskotka-lis"),
            toy("Ośmiorniczka Lila", "Pluszaki", 1699, 2199L, "p-maskotka-osmiornica"),
            toy("Dinozaur Groszek", "Pluszaki", 2299, 2999L, "p-maskotka-dinozaur"),
            toy("Piramidka Misio", "Puzzle i łamigłówki", 1999, 2499L, "p-zabawka-01"),
            toy("Kostka Odkrywca", "Puzzle i łamigłówki", 2999, 3999L, "p-zabawka-02"),
            toy("Piesek Tuptuś", "Zabawa na dworze", 2499, 3299L, "p-zabawka-03"),
            toy("Kaczuszka Klara", "Do kąpieli", 1699, 2199L, "p-zabawka-04"),
            toy("Słonik Trąbuś", "Zabawa na dworze", 2299, 2999L, "p-zabawka-05"))),
            Map.entry("VELMIRA", List.of(
            new Sample("Nawilżające serum do twarzy", "Nawilżanie", 11900, null, List.of(), "tpl:velmira/p-serum",
                    "Lekka, aksamitna konsystencja · 30 ml\n" + DESC),
            new Sample("Delikatny żel oczyszczający", "Oczyszczanie", 6900, null, List.of(), "tpl:velmira/p-zel",
                    "Codzienny rytuał oczyszczania · 100 ml\n" + DESC),
            new Sample("Krem nawilżający na dzień", "Glow", 9900, null, List.of(), "tpl:velmira/p-krem",
                    "Otulająca konsystencja · 50 ml\n" + DESC),
            new Sample("Zestaw codziennej pielęgnacji", "Zestawy", 24900, 28700L, List.of(), "tpl:velmira/p-zestaw",
                    "Serum + żel + krem · 3 produkty\n" + DESC),
            new Sample("Krem ochronny SPF 50", "Ochrona SPF", 10900, null, List.of(), "tpl:velmira/p-spf",
                    "Lekka ochrona na co dzień · 50 ml\n" + DESC),
            new Sample("Kojący tonik do twarzy", "Oczyszczanie", 7900, null, List.of(), "tpl:velmira/p-tonik",
                    "Ukojenie po oczyszczaniu · 150 ml\n" + DESC),
            new Sample("Odżywczy olejek do twarzy", "Glow", 12900, null, List.of(), "tpl:velmira/p-olejek",
                    "Wieczorny rytuał · 30 ml\n" + DESC),
            new Sample("Maska nawilżająca", "Nawilżanie", 8900, null, List.of(), "tpl:velmira/p-maska",
                    "Chwila dla skóry · 75 ml\n" + DESC),
            new Sample("Krem pod oczy", "Nawilżanie", 9500, null, List.of(), "tpl:velmira/p-krem-oczy",
                    "Delikatna skóra wokół oczu · 15 ml\n" + DESC))),
            Map.entry("LULLORA", List.of(
            baby("Balsam do ciała", "Pielęgnacja", 3990, null, "balm"),
            baby("Krem nawilżający", "Pielęgnacja", 4490, null, "cream"),
            baby("Szampon dla maluszka", "Kąpiel", 3290, 3990L, "shampoo"),
            baby("Chusteczki pielęgnacyjne", "Higiena", 1990, null, "wipes"),
            baby("Olejek do masażu", "Pielęgnacja", 4690, null, "oil"),
            baby("Mleczko do ciała", "Kąpiel", 4290, null, "lotion"),
            baby("Miękki króliczek", "Zabawki", 6990, null, "bunny"),
            baby("Gryzak kolorowy", "Zabawki", 3590, null, "teether"),
            baby("Miseczka z łyżeczką", "Karmienie", 5990, null, "bowl"))),
            Map.entry("RYTM", List.of(
                    new Sample("Whey Protein", "Odżywki", 11900, null, List.of(), "tpl:rytm/p-1", "Białko serwatkowe, 900 g."),
                    new Sample("Kreatyna", "Odżywki", 5900, null, List.of(), "tpl:rytm/p-2", "Monohydrat kreatyny, 300 g."),
                    new Sample("Elektrolity", "Odżywki", 4900, null, List.of(), "tpl:rytm/p-3", "Mieszanka elektrolitów, 250 g."),
                    new Sample("Pre Workout", "Odżywki", 8900, null, List.of(), "tpl:rytm/p-4", "Mieszanka przedtreningowa, 300 g."))),
            Map.entry("BABEL", List.of(
                    new Sample("Malina", "Lemoniady", 890, null, List.of(), "tpl:babel/p-1", "Malinowa lemoniada z delikatnymi bąbelkami. 330 ml."),
                    new Sample("Limonka", "Lemoniady", 890, null, List.of(), "tpl:babel/p-2", "Orzeźwiająca limonka z nutą mięty. 330 ml."),
                    new Sample("Pomarańcza", "Lemoniady", 890, null, List.of(), "tpl:babel/p-3", "Soczysta pomarańcza z odrobiną grejpfruta. 330 ml."),
                    new Sample("Borówka", "Lemoniady", 890, null, List.of(), "tpl:babel/p-4", "Borówkowa lemoniada z cytryną. 330 ml."))),
            Map.entry("FALA", List.of(
                    new Sample("Poranna Fala • 250 g", "Espresso", 4900, null, List.of(), "tpl:fala/p-1", "Mleczna czekolada, karmel i orzech laskowy. Średnio palone ziarna do ekspresu i kawiarki."),
                    new Sample("Mocny Przypływ • 250 g", "Espresso", 5500, null, List.of(), "tpl:fala/p-2", "Ciemniejsza mieszanka o nutach kakao i suszonej śliwki. Wyrazista także z mlekiem."),
                    new Sample("Etiopia Guji • 250 g", "Na przelew", 6900, null, List.of(), "tpl:fala/p-3", "Jaśmin, brzoskwinia i cytrusy. Jasno palona kawa ziarnista do drippera."),
                    new Sample("Kolumbia Huila • 250 g", "Na przelew", 5900, null, List.of(), "tpl:fala/p-4", "Słodycz czerwonych owoców z delikatnym finiszem toffi. Polecamy do przelewu."),
                    new Sample("Filiżanka Wiśnia • 90 ml", "Ceramika", 4500, null, List.of(), "tpl:fala/p-5", "Porcelanowa filiżanka ze spodkiem w głębokim odcieniu wiśni."),
                    new Sample("Dripper ceramiczny", "Ceramika", 8900, null, List.of(), "tpl:fala/p-6", "Żłobkowana ceramika do parzenia jednej lub dwóch filiżanek kawy."),
                    new Sample("Dzbanek do kawy • 500 ml", "Akcesoria", 7900, null, List.of(), "tpl:fala/p-7", "Szklany serwer z wygodnym uchwytem do podawania świeżego przelewu."),
                    new Sample("Torba Fala", "Akcesoria", 3900, null, List.of(), "tpl:fala/p-8", "Bawełniana torba z długimi uchwytami i wiśniowym nadrukiem."))),
            Map.entry("VOLTO", List.of(
                    new Sample("Nova Pro 256 GB", "Smartfony", 329900, null, List.of(), "tpl:volto/p-1", "Niebieska obudowa i trzy obiektywy. 256 GB pamięci na zdjęcia i aplikacje."),
                    new Sample("AeroBook 14 • 16/512 GB", "Laptopy", 429900, null, List.of(), "tpl:volto/p-2", "Lekki laptop z 14-calowym ekranem, 16 GB RAM i dyskiem SSD 512 GB."),
                    new Sample("Wave ANC", "Słuchawki", 69900, null, List.of(), "tpl:volto/p-3", "Nauszne słuchawki z aktywnym tłumieniem hałasu i miękkimi poduszkami."),
                    new Sample("Tab Air 11″", "Tablety", 179900, null, List.of(), "tpl:volto/p-4", "Ekran 11 cali do czytania, szkicowania i oglądania filmów."),
                    new Sample("Pad One Wireless", "Gaming", 24900, null, List.of(), "tpl:volto/p-5", "Bezprzewodowy kontroler z dwoma drążkami analogowymi."),
                    new Sample("Focus M50 + 35 mm", "Aparaty", 349900, null, List.of(), "tpl:volto/p-6", "Kompaktowy bezlusterkowiec z obiektywem 35 mm."),
                    new Sample("Pulse S 44 mm", "Smartwatche", 89900, null, List.of(), "tpl:volto/p-7", "Koperta 44 mm, czarny pasek i pomiar aktywności."),
                    new Sample("Pods Mini", "Audio", 44900, null, List.of(), "tpl:volto/p-8", "Douszne słuchawki z kieszonkowym etui ładującym."))),
            Map.entry("AUTOMOTO", List.of(
            auto("Olej silnikowy 5W-30, 5 l", "Oleje i płyny", 15990, 18990L, 1, "Przykładowy olej silnikowy. Dobierz normę i aprobatę do instrukcji pojazdu."),
            auto("Filtr oleju – wkład", "Filtry", 2490, null, 2, "Wkład filtracyjny. Wymiary i numer OE wymagają potwierdzenia."),
            auto("Filtr kabinowy", "Filtry", 4590, null, 3, "Filtr do układu wentylacji. Sprawdź dopasowanie do modelu pojazdu."),
            auto("Tarcze hamulcowe – komplet", "Hamulce", 25900, null, 4, "Komplet tarcz. Średnicę, grubość i numer OE należy potwierdzić przed zakupem."),
            auto("Klocki hamulcowe – komplet", "Hamulce", 11990, 14990L, 5, "Zestaw klocków. Zgodność z zaciskiem i pojazdem wymaga weryfikacji."),
            auto("Wycieraczki płaskie – zestaw", "Wycieraczki", 6990, null, 6, "Para wycieraczek. Sprawdź długości i typ mocowania."),
            auto("Świece zapłonowe – komplet", "Elektryka", 8990, null, 7, "Komplet świec zapłonowych. Typ gwintu i numer referencyjny wymagają potwierdzenia."),
            auto("Akumulator 12 V 60 Ah", "Elektryka", 32900, 36900L, 8, "Przykładowy akumulator. Sprawdź technologię, wymiary, biegunowość i wymagania pojazdu."),
            auto("Kompresor samochodowy 12 V", "Warsztat", 13900, null, 9, "Przenośny kompresor do opon. Parametry i instrukcja wymagają uzupełnienia."),
            auto("Podnośnik hydrauliczny 2 t", "Warsztat", 19900, null, 10, "Podnośnik warsztatowy. Udźwig jest przykładowy; rzeczywiste parametry muszą pochodzić od producenta."),
            auto("Płyn do spryskiwaczy, 5 l", "Oleje i płyny", 1990, null, 11, "Płyn do spryskiwaczy. Temperatura stosowania zależy od rzeczywistego produktu."),
            auto("Żarówki halogenowe H7 – para", "Oświetlenie", 3990, null, 12, "Para żarówek. Dobierz typ do reflektora i homologacji pojazdu."))),
            Map.entry("DISTRICTSTUDIO", List.of(
            street("UTILITY PUFFER", "Kurtki", 64900, null, "S,M,L,XL", 1, "Pikowana kurtka z kapturem, wzór kamuflażowy."),
            street("CANVAS WORK JACKET", "Kurtki", 44900, null, "S,M,L,XL", 2, "Luźna kurtka robocza z naszywanymi kieszeniami."),
            street("GARAGE ZIP JACKET", "Kurtki", 47900, null, "S,M,L,XL", 3, "Krótka kurtka z zamkiem i kontrastowym kołnierzem."),
            street("FLIGHT BOMBER", "Kurtki", 49900, 59900L, "S,M,L,XL", 4, "Kurtka bomber o klasycznych proporcjach."),
            street("WASHED HOODIE", "Bluzy", 28900, null, "S,M,L,XL,XXL", 5, "Bluza z kapturem i kieszenią kangurką."),
            street("CORE CREWNECK", "Bluzy", 23900, 29900L, "S,M,L,XL", 6, "Bluza z okrągłym dekoltem i minimalistycznym nadrukiem."),
            street("ORBIT GRAPHIC TEE", "T-shirty", 14900, null, "S,M,L,XL", 7, "T-shirt o swobodnym kroju z grafiką Orbit."),
            street("GRID LOGO TEE", "T-shirty", 12900, 15900L, "S,M,L,XL", 8, "Czarny T-shirt z graficznym znakiem District."),
            street("LOOSE DENIM", "Spodnie", 32900, null, "28,30,32,34,36", 9, "Jeansy o szerokich nogawkach z efektem sprania."),
            street("FIELD CARGO", "Spodnie", 34900, null, "28,30,32,34,36", 10, "Spodnie cargo z dużymi kieszeniami."),
            street("D LOGO CAP", "Czapki", 11900, null, "", 11, "Czapka z regulacją obwodu."),
            street("UTILITY CROSSBODY", "Akcesoria", 18900, 22900L, "", 12, "Torba z regulowanym paskiem i kieszeniami."))),
            Map.entry("NORDIVO", List.of(
            furniture("Fotel Chester", "Fotele", 189900, null, "fotel-chester"),
            furniture("Stolik kawowy Orbit", "Stoły i stoliki", 84900, null, "stolik-orbit"),
            furniture("Biurko Elmo", "Biurka", 159900, null, "biurko-elmo"),
            furniture("Fotel bujany Serenity", "Fotele", 149900, null, "fotel-bujany"),
            furniture("Komoda Rustic", "Komody i regały", 119900, null, "komoda-rustic"),
            furniture("Regał Cascade", "Komody i regały", 139900, null, "regal-cascade"),
            furniture("Łóżko Aurora", "Sypialnia", 299900, null, "lozko-aurora"),
            furniture("Krzesło Maple", "Krzesła", 37900, null, "krzeslo-maple"),
            furniture("Fotel Coastal", "Fotele", 99900, null, "fotel-coastal"),
            furniture("Zestaw salonowy Nordic", "Zestawy", 399900, 459900L, "zestaw-salon"))));

    /** Streetwear of District: sizes become the product's variants; photos from the template's demo package. */
    private static Sample street(String name, String category, long price, Long compareAt, String sizes, int image, String description) {
        return new Sample(name, category, price, compareAt, sizes.isEmpty() ? List.of() : List.of(sizes.split(",")), "tpl:district/p-" + image,
                description + "\n" + DESC);
    }

    private static Sample auto(String name, String category, long price, Long compareAt, int image, String description) {
        return new Sample(name, category, price, compareAt, List.of(), "tpl:automoto/p-" + image, description + "\n" + DESC);
    }

    /** The first line of the description (shown on the cards) is the category, as in the design. */
    private static Sample furniture(String name, String category, long price, Long compareAt, String image) {
        return new Sample(name, category, price, compareAt, List.of(), "tpl:nordivo/p-" + image, category + "\n" + DESC);
    }

    private static Sample baby(String name, String category, long price, Long compareAt, String image) {
        return new Sample(name, category, price, compareAt, List.of(), "tpl:lullora/p-" + image, DESC);
    }

    private static Sample toy(String name, String category, long price, Long compareAt, String image) {
        return new Sample(name, category, price, compareAt, List.of(), "tpl:bawiloo/" + image, DESC);
    }

    private final Products products;
    private final Categories categories;
    private final AuditLog auditLog;

    ThemeSamples(Products products, Categories categories, AuditLog auditLog) {
        this.products = products;
        this.categories = categories;
        this.auditLog = auditLog;
    }

    /** Cards per template code, for the storefront preview. */
    public static Map<String, List<SampleCard>> cards() {
        Map<String, List<SampleCard>> out = new HashMap<>();
        SAMPLES.forEach((code, list) -> out.put(code, list.stream().map(s -> new SampleCard(s.name(), s.category(), s.priceMinor(), s.compareAtMinor(),
                ThemeAssets.find(s.image()).map(a -> a.urls().get("w400")).orElse(null))).toList()));
        return out;
    }

    /**
     * Adds the template's example products to the current store: missing categories are created, products whose name
     * already exists are skipped (safe to repeat). Products are active with 10 pcs per variant; photos are copied into
     * the store's media, so the merchant owns and can change them. Plan limits apply as for any new product.
     */
    public int importInto(String code) {
        List<Sample> list = SAMPLES.get(code);
        if (list == null) throw new BusinessRuleException("NO_SAMPLES", "Ten szablon nie ma przykładowych produktów.");
        UUID tenant = TenantContext.requireTenantId();
        Map<String, UUID> cats = new HashMap<>();
        for (CatalogViews.CategoryView c : categories.list()) cats.putIfAbsent(c.name().toLowerCase(Locale.ROOT), c.id());
        var existing = products.search(null, null, null, false, Products.Sort.NAME, org.springframework.data.domain.PageRequest.of(0, 1000))
                .map(r -> r.name().toLowerCase(Locale.ROOT)).toSet();
        // Categories first, in the template's order (the menu follows category order), with the template's pictures
        for (SampleCategory c : CATEGORIES.getOrDefault(code, List.of())) {
            String key = c.name().toLowerCase(Locale.ROOT);
            if (cats.containsKey(key)) continue;
            UUID id = categories.create(new Categories.CategoryInput(c.name(), null, null, null, null, true, null, null, 0)).id();
            cats.put(key, id);
            categories.setImage(id, bytes(c.image()));
        }
        for (Sample s : list) {
            if (existing.contains(s.name().toLowerCase(Locale.ROOT))) continue;
            cats.computeIfAbsent(s.category().toLowerCase(Locale.ROOT),
                    k -> categories.create(new Categories.CategoryInput(s.category(), null, null, null, null, true, null, null, 0)).id());
        }
        int created = 0;
        // Created last-to-first: "newest" listings then show them in the template's order
        for (Sample s : list.reversed()) {
            if (existing.contains(s.name().toLowerCase(Locale.ROOT))) continue;
            UUID category = cats.computeIfAbsent(s.category().toLowerCase(Locale.ROOT),
                    k -> categories.create(new Categories.CategoryInput(s.category(), null, null, null, null, true, null, null, 0)).id());
            List<Products.OptionInput> options = s.sizes().isEmpty() ? List.of() : List.of(new Products.OptionInput("Rozmiar", s.sizes()));
            List<Products.VariantInput> variants = new ArrayList<>();
            if (s.sizes().isEmpty()) variants.add(variant(Map.of(), s));
            else for (String size : s.sizes()) variants.add(variant(Map.of("Rozmiar", size), s));
            var product = products.create(new Products.ProductInput(s.name(), null, s.description(), ProductStatus.ACTIVE, ProductType.PHYSICAL,
                    null, null, List.of(category), null, null, options, variants, 0));
            for (String photo : s.gallery()) products.addImage(product.id(), bytes(photo), s.name());
            created++;
        }
        auditLog.record(AuditEntry.tenant("theme.samples.imported", tenant, "theme", null).with(Map.of("template", code, "created", created)));
        return created;
    }

    private static Products.VariantInput variant(Map<String, String> options, Sample s) {
        return new Products.VariantInput(null, options, null, null, s.priceMinor(), s.compareAtMinor(), null, 800, null, null, null, true, false, 10);
    }

    /**
     * The picture imported for a sample: the full-quality "-sample.png" when the template ships one (transparent
     * cut-outs from the designer, kept transparent by the image pipeline), otherwise the template's JPEG.
     */
    private static byte[] bytes(String ref) {
        String name = ref.substring(ref.indexOf('/') + 1);
        String template = ref.substring(ThemeAssets.PREFIX.length(), ref.indexOf('/'));
        String sample = "themes/" + template + "/" + name + "-sample.png";
        String path = new ClassPathResource(sample).exists() ? sample : ThemeAssets.resource(template, name + "-w1200.jpg").orElseThrow();
        try (InputStream in = new ClassPathResource(path).getInputStream()) {
            return in.readAllBytes();
        } catch (IOException e) {
            throw new IllegalStateException("Missing template image " + path, e);
        }
    }
}
