package pl.shopivo.themes;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Images that ship with a template (its banner, tiles, editorial photos). They live next to the template's code
 * ({@code resources/themes/<template>/<name>-w400.jpg} and {@code -w1200.jpg}) and are shared by every store — a store
 * never gets a copy. Sections and settings point at them with a reference such as {@code tpl:bawiloo/p-robot-bolek}; when the
 * merchant picks their own photo, the reference is simply replaced by the id of an image from the store's library.
 * Sources and licences of every file: docs/THEME_ASSETS.md.
 */
public final class ThemeAssets {

    private ThemeAssets() {
    }

    public static final String PREFIX = "tpl:";
    /** Variants served for every asset — the same widths as uploaded images, so pages treat both alike. */
    public static final List<String> VARIANTS = List.of("w400", "w1200");
    static final Pattern REF = Pattern.compile("^tpl:([a-z0-9]{2,20})/([a-z0-9-]{2,40})$");

    /** One template image: reference stored in the theme, label for the editor, URLs of its variants. */
    public record Asset(String ref, String template, String label, Map<String, String> urls) {
    }

    private static Asset asset(String template, String name, String label) {
        return asset(template, name, label, "jpg");
    }

    /** {@code webp} only for images that need transparency (e.g. a cut-out banner); everything else is JPEG. */
    private static Asset asset(String template, String name, String label, String ext) {
        Map<String, String> urls = new LinkedHashMap<>();
        for (String v : VARIANTS) urls.put(v, "/api/v1/theme-assets/" + template + "/" + name + "-" + v + "." + ext);
        return new Asset(PREFIX + template + "/" + name, template, label, Map.copyOf(urls));
    }

    public static final List<Asset> ALL = List.of(
            asset("bawiloo", "cat-pluszaki", "Kategoria — pluszaki"),
            asset("bawiloo", "cat-outdoor", "Kategoria — na dworze"),
            asset("bawiloo", "cat-kapiel", "Kategoria — do kąpieli"),
            asset("bawiloo", "cat-plastyczne", "Kategoria — plastyka"),
            asset("bawiloo", "cat-figurki", "Kategoria — figurki"),
            asset("bawiloo", "cat-ukladanki", "Kategoria — układanki"),
            asset("bawiloo", "p-pingwin-lotek", "Produkt — pingwin"),
            asset("bawiloo", "p-kotka-kokardka", "Produkt — kotka"),
            asset("bawiloo", "p-dinozaur-gucio", "Produkt — dinozaur"),
            asset("bawiloo", "p-piesek-bosman", "Produkt — piesek"),
            asset("bawiloo", "p-robot-bolek", "Produkt — robot"),
            asset("bawiloo", "p-jednorozec-iskierka", "Produkt — jednorożec"),
            asset("bawiloo", "p-zabawka-01", "Produkt — piramidka"),
            asset("bawiloo", "p-zabawka-02", "Produkt — kostka"),
            asset("bawiloo", "p-zabawka-03", "Produkt — piesek na kółkach"),
            asset("bawiloo", "p-zabawka-04", "Produkt — kaczuszka"),
            asset("bawiloo", "p-zabawka-05", "Produkt — słonik"),
            asset("bawiloo", "p-maskotka-krolik", "Produkt — króliczek"),
            asset("bawiloo", "p-maskotka-mis", "Produkt — miś"),
            asset("bawiloo", "p-maskotka-lis", "Produkt — lisek"),
            asset("bawiloo", "p-maskotka-osmiornica", "Produkt — ośmiorniczka"),
            asset("bawiloo", "p-maskotka-dinozaur", "Produkt — dinozaur pluszowy"),
            asset("lunea", "p-1", "Figi z wysokim stanem"),
            asset("lunea", "p-2", "Bokserki Szałwia"),
            asset("lunea", "p-3", "Top bez fiszbin"),
            asset("lunea", "p-4", "Komplet Śmietanka"),
            asset("lunea", "p-5", "Top Błękit"),
            asset("lunea", "p-6", "Piżama Róża"),
            asset("lunea", "p-7", "Bokserki Noc"),
            asset("lunea", "p-8", "Body Karmel"),
            asset("lunea", "p-9", "Figi — przód"),
            asset("lunea", "p-10", "Figi — bok"),
            asset("lunea", "p-11", "Figi — detal"),
            asset("lunea", "p-12", "Figi — tył"),
            asset("lunea", "preview", "Podgląd szablonu — komputer"),
            asset("lunea", "preview-phone", "Podgląd szablonu — telefon"),
            asset("maison", "p-1", "Płaszcz z wełny"),
            asset("maison", "p-2", "Kurtka z kołnierzem"),
            asset("maison", "p-3", "Jedwabna koszula"),
            asset("maison", "p-4", "Sweter z merynosów"),
            asset("maison", "p-5", "Kardigan z kaszmiru"),
            asset("maison", "p-6", "Koszula Oxford"),
            asset("maison", "p-7", "Kurtka z zamszu"),
            asset("maison", "p-8", "Płaszcz dwurzędowy"),
            asset("maison", "preview", "Podgląd szablonu — komputer"),
            asset("maison", "preview-phone", "Podgląd szablonu — telefon"),
            asset("verra", "p-1", "Legginsy Forma", "webp"),
            asset("verra", "p-2", "Top Line", "webp"),
            asset("verra", "p-3", "Koszulka Core", "webp"),
            asset("verra", "p-4", "Bluza Flow", "webp"),
            asset("verra", "preview", "Podgląd szablonu — komputer"),
            asset("verra", "preview-phone", "Podgląd szablonu — telefon"),
            asset("rytm", "p-1", "Whey Protein", "webp"),
            asset("rytm", "p-2", "Kreatyna", "webp"),
            asset("rytm", "p-3", "Elektrolity", "webp"),
            asset("rytm", "p-4", "Pre Workout", "webp"),
            asset("rytm", "preview", "Podgląd szablonu — komputer"),
            asset("rytm", "preview-phone", "Podgląd szablonu — telefon"),
            asset("babel", "p-1", "Malina", "webp"),
            asset("babel", "p-2", "Limonka", "webp"),
            asset("babel", "p-3", "Pomarańcza", "webp"),
            asset("babel", "p-4", "Borówka", "webp"),
            asset("babel", "preview", "Podgląd szablonu — komputer"),
            asset("babel", "preview-phone", "Podgląd szablonu — telefon"),
            asset("fala", "p-1", "Poranna Fala • 250 g"),
            asset("fala", "p-2", "Mocny Przypływ • 250 g"),
            asset("fala", "p-3", "Etiopia Guji • 250 g"),
            asset("fala", "p-4", "Kolumbia Huila • 250 g"),
            asset("fala", "p-5", "Filiżanka Wiśnia • 90 ml"),
            asset("fala", "p-6", "Dripper ceramiczny"),
            asset("fala", "p-7", "Dzbanek do kawy • 500 ml"),
            asset("fala", "p-8", "Torba Fala"),
            asset("fala", "preview", "Podgląd szablonu — komputer"),
            asset("fala", "preview-phone", "Podgląd szablonu — telefon"),
            asset("volto", "p-1", "Produkt — Nova Pro 256 GB"),
            asset("volto", "p-2", "Produkt — AeroBook 14 • 16/512 GB"),
            asset("volto", "p-3", "Produkt — Wave ANC"),
            asset("volto", "p-4", "Produkt — Tab Air 11″"),
            asset("volto", "p-5", "Produkt — Pad One Wireless"),
            asset("volto", "p-6", "Produkt — Focus M50 + 35 mm"),
            asset("volto", "p-7", "Produkt — Pulse S 44 mm"),
            asset("volto", "p-8", "Produkt — Pods Mini"),
            asset("volto", "preview", "Podgląd szablonu — komputer"),
            asset("volto", "preview-phone", "Podgląd szablonu — telefon"),
            asset("automoto", "p-1", "Produkt — Olej silnikowy 5W-30"),
            asset("automoto", "p-2", "Produkt — Filtr oleju"),
            asset("automoto", "p-3", "Produkt — Filtr kabinowy"),
            asset("automoto", "p-4", "Produkt — Tarcze hamulcowe"),
            asset("automoto", "p-5", "Produkt — Klocki hamulcowe"),
            asset("automoto", "p-6", "Produkt — Wycieraczki płaskie"),
            asset("automoto", "p-7", "Produkt — Świece zapłonowe"),
            asset("automoto", "p-8", "Produkt — Akumulator 12 V 60 Ah"),
            asset("automoto", "p-9", "Produkt — Kompresor samochodowy"),
            asset("automoto", "p-10", "Produkt — Podnośnik hydrauliczny"),
            asset("automoto", "p-11", "Produkt — Płyn do spryskiwaczy"),
            asset("automoto", "p-12", "Produkt — Żarówki halogenowe H7"),
            asset("district", "p-1", "Produkt — Utility Puffer"),
            asset("district", "p-2", "Produkt — Canvas Work Jacket"),
            asset("district", "p-3", "Produkt — Garage Zip Jacket"),
            asset("district", "p-4", "Produkt — Flight Bomber"),
            asset("district", "p-5", "Produkt — Washed Hoodie"),
            asset("district", "p-6", "Produkt — Core Crewneck"),
            asset("district", "p-7", "Produkt — Orbit Graphic Tee"),
            asset("district", "p-8", "Produkt — Grid Logo Tee"),
            asset("district", "p-9", "Produkt — Loose Denim"),
            asset("district", "p-10", "Produkt — Field Cargo"),
            asset("district", "p-11", "Produkt — D Logo Cap"),
            asset("district", "p-12", "Produkt — Utility Crossbody"),
            asset("velmira", "p-serum", "Produkt — serum"),
            asset("velmira", "p-zel", "Produkt — żel oczyszczający"),
            asset("velmira", "p-krem", "Produkt — krem"),
            asset("velmira", "p-zestaw", "Produkt — zestaw"),
            asset("velmira", "p-spf", "Produkt — krem SPF 50"),
            asset("velmira", "p-tonik", "Produkt — tonik"),
            asset("velmira", "p-olejek", "Produkt — olejek"),
            asset("velmira", "p-maska", "Produkt — maska"),
            asset("velmira", "p-krem-oczy", "Produkt — krem pod oczy"),
            asset("velmira", "cat-nawilzenie", "Kategoria — nawilżanie"),
            asset("velmira", "cat-oczyszczanie", "Kategoria — oczyszczanie"),
            asset("velmira", "cat-glow", "Kategoria — glow"),
            asset("velmira", "cat-zestawy", "Kategoria — zestawy"),
            asset("velmira", "cat-spf", "Kategoria — ochrona SPF"),
            asset("lullora", "p-balm", "Produkt — balsam"),
            asset("lullora", "p-cream", "Produkt — krem"),
            asset("lullora", "p-shampoo", "Produkt — szampon"),
            asset("lullora", "p-wipes", "Produkt — chusteczki"),
            asset("lullora", "p-oil", "Produkt — olejek"),
            asset("lullora", "p-lotion", "Produkt — mleczko"),
            asset("lullora", "p-bunny", "Produkt — króliczek"),
            asset("lullora", "p-teether", "Produkt — gryzak"),
            asset("lullora", "p-bowl", "Produkt — miseczka"),
            // Gallery previews of v2 templates: screenshots of the template's demo (computer and phone)
            asset("bawiloo", "preview", "Podgląd szablonu — komputer"),
            asset("bawiloo", "preview-phone", "Podgląd szablonu — telefon"),
            asset("velmira", "preview", "Podgląd szablonu — komputer"),
            asset("velmira", "preview-phone", "Podgląd szablonu — telefon"),
            asset("lullora", "preview", "Podgląd szablonu — komputer"),
            asset("lullora", "preview-phone", "Podgląd szablonu — telefon"),
            asset("nordivo", "p-fotel-chester", "Produkt — fotel Chester"),
            asset("nordivo", "p-stolik-orbit", "Produkt — stolik Orbit"),
            asset("nordivo", "p-biurko-elmo", "Produkt — biurko Elmo"),
            asset("nordivo", "p-fotel-bujany", "Produkt — fotel bujany"),
            asset("nordivo", "p-komoda-rustic", "Produkt — komoda Rustic"),
            asset("nordivo", "p-regal-cascade", "Produkt — regał Cascade"),
            asset("nordivo", "p-lozko-aurora", "Produkt — łóżko Aurora"),
            asset("nordivo", "p-krzeslo-maple", "Produkt — krzesło Maple"),
            asset("nordivo", "p-fotel-coastal", "Produkt — fotel Coastal"),
            asset("nordivo", "p-zestaw-salon", "Produkt — zestaw salonowy"),
            asset("nordivo", "preview", "Podgląd szablonu — komputer"),
            asset("nordivo", "preview-phone", "Podgląd szablonu — telefon"));

    public static boolean isRef(String value) {
        return value != null && value.startsWith(PREFIX);
    }

    public static Optional<Asset> find(String ref) {
        return ALL.stream().filter(a -> a.ref().equals(ref)).findFirst();
    }

    /** Classpath location of a served file, only for registered assets and variants (nothing else is reachable). */
    public static Optional<String> resource(String template, String file) {
        for (Asset a : ALL) {
            if (!a.template().equals(template)) continue;
            for (String url : a.urls().values()) {
                if (url.endsWith("/" + template + "/" + file)) return Optional.of("themes/" + template + "/" + file);
            }
        }
        return Optional.empty();
    }

    /** Reference → URLs (merged with the store's library for the storefront and the editor). */
    public static Map<String, Map<String, String>> urls() {
        Map<String, Map<String, String>> out = new LinkedHashMap<>();
        for (Asset a : ALL) out.put(a.ref(), a.urls());
        return out;
    }

    /**
     * Validates an image value: empty, a UUID of an image in the store's library, or a known template reference.
     * Returns the normalised value; throws IllegalArgumentException with the given message otherwise.
     */
    static String image(String value, String error) {
        String v = value == null ? "" : value.strip();
        if (v.isEmpty()) return v;
        if (isRef(v)) {
            if (!REF.matcher(v).matches() || find(v).isEmpty()) throw new IllegalArgumentException(error);
            return v;
        }
        try {
            return java.util.UUID.fromString(v).toString();
        } catch (IllegalArgumentException e) {
            throw new IllegalArgumentException(error);
        }
    }
}
