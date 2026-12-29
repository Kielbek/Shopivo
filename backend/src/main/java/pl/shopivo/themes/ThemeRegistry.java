package pl.shopivo.themes;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * The store templates (template packages in {@code templates/<name>/}). A store keeps only the chosen template's code;
 * its look — sections, texts, images, colours — lives in the template document (see {@link TemplateDocs}).
 */
public final class ThemeRegistry {

    private ThemeRegistry() {
    }

    /** {@code colors}: the template's main colours for the gallery swatches (main, accent, background, text). */
    public record Preset(String code, String name, String description, List<String> colors) {
    }

    /** Template of a new store, and of a store whose template no longer exists. */
    public static final String DEFAULT_CODE = "VELMIRA";

    /**
     * Templates retired earlier (the old engine's Atelier, Róża, Volt, Bajka, Ostoja, Sprint, Tor, Kruszec and Véra):
     * stores that used one are shown with the closest current template. Migration V32 rewrote the stored codes; this
     * stays for anything older read back from a backup.
     */
    static final Map<String, String> RETIRED = Map.of("BEAUTY", "VELMIRA", "TOYS", "BAWILOO", "HOME", "NORDIVO");

    public static final List<Preset> PRESETS = List.of(
            new Preset("BAWILOO", "Bawiloo", "Radosny, jasny sklep z zabawkami: złoty nagłówek, kategorie ze zdjęciami bez tła, slider promocji i ilustrowane korzyści.",
                    List.of("#F8BF73", "#EBA32B", "#FFFFFF", "#382319")),
            new Preset("VELMIRA", "Velmira", "Spokojny sklep z kosmetykami premium: szałwiowa zieleń, duży slider, karuzela produktów z zakładkami, rytuały krok po kroku i FAQ.",
                    List.of("#28372B", "#68765D", "#FFFFFF", "#283129")),
            new Preset("LULLORA", "Lullora", "Jasny sklep dla rodziców i maluszków: zieleń i mięta, zdjęcie z wycięciami, katalog z filtrem kategorii na stronie głównej.",
                    List.of("#079B68", "#075D43", "#FFFFFF", "#24352F")),
            new Preset("NORDIVO", "Nordivo", "Jasny sklep meblowy: zdjęcie aranżacji z cenami produktów, karuzela nowości, katalog z filtrem kategorii i slider zestawów.",
                    List.of("#1F201E", "#A7683D", "#FFFFFF", "#22221F")),
            new Preset("DISTRICTSTUDIO", "DISTRICT / 02 — Grid edition", "Katalog fotograficzny streetwear. Centralne menu, siatka 4/3/2, edytowalna kampania i minimalistyczny koszyk.",
                    List.of("#111111", "#A72B25", "#FFFFFF", "#111111")),
            new Preset("LUNEA", "LUNEA — bielizna", "Jasny katalog z bocznym menu i galerią zdjęć.",
                    List.of("#171717", "#444444", "#FFFFFF", "#171717")),
            new Preset("MAISON", "MAISON — moda klasyczna", "Jasna sesja studyjna, klasyczna typografia i kolekcja z menu kategorii.",
                    List.of("#171717", "#444444", "#FFFFFF", "#171717")),
            new Preset("VERRA", "VERRA — moda sportowa", "Panoramiczna kampania, jasna nawigacja i przewijana kolekcja.",
                    List.of("#171717", "#444444", "#FFFFFF", "#171717")),
            new Preset("RYTM", "RYTM — odżywki sportowe", "Sportowy baner, ciemne tło i limonkowe akcenty.",
                    List.of("#C4FA32", "#A9DF22", "#111214", "#F5F6F7")),
            new Preset("BABEL", "Bąbel — napoje owocowe", "Słoneczny baner, owocowe kolory i kolekcja smaków.",
                    List.of("#191741", "#201A51", "#FFF9ED", "#191741")),
            new Preset("FALA", "Fala Coffee — palarnia kawy", "Kremowe fale, fotografia na całą szerokość i sklep z kawą oraz akcesoriami.",
                    List.of("#961128", "#561526", "#FFF4DD", "#511727")),
            new Preset("VOLTO", "Volto — elektronika", "Jasny sklep z elektroniką, zdjęciami kategorii i kolekcjami produktów.",
                    List.of("#0855DC", "#080F1D", "#FFFFFF", "#101827")),
            new Preset("AUTOMOTO", "AutoMoto — części i akcesoria", "Klasyczny sklep motoryzacyjny, wyszukiwarka, kategorie, czytelne karty produktów, responsywny proces zakupu.",
                    List.of("#BF4B0D", "#172B44", "#FFFFFF", "#172437")));

    /** Current template code for a stored one: retired and unknown codes get their successor or the default. */
    public static String current(String code) {
        if (code == null) return DEFAULT_CODE;
        String c = RETIRED.getOrDefault(code, code);
        return preset(c).isPresent() ? c : DEFAULT_CODE;
    }

    public static Optional<Preset> preset(String code) {
        return PRESETS.stream().filter(p -> p.code().equals(code)).findFirst();
    }
}
