package pl.shopivo.storefront;

import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import pl.shopivo.catalog.PublicCatalog.FeedItem;

/**
 * Product feeds of a store, built from what customers can buy now:
 * <ul>
 *   <li>Google Merchant Center (RSS 2.0 with the {@code g:} namespace) — the same file is accepted by the Meta
 *   (Facebook/Instagram) catalogue;</li>
 *   <li>Ceneo (its XML offers format; only available products).</li>
 * </ul>
 * Every value comes from the catalogue and is escaped; descriptions are the product's text without Markdown.
 */
final class ProductFeeds {

    private ProductFeeds() {
    }

    static String google(String storeName, String base, List<FeedItem> items) {
        StringBuilder x = new StringBuilder(64 + items.size() * 900);
        x.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<rss version=\"2.0\" xmlns:g=\"http://base.google.com/ns/1.0\">\n<channel>\n");
        x.append("<title>").append(esc(storeName)).append("</title>\n<link>").append(esc(base + "/")).append("</link>\n");
        x.append("<description>").append(esc("Produkty sklepu " + storeName)).append("</description>\n");
        for (FeedItem i : items) {
            x.append("<item>\n");
            tag(x, "g:id", i.variantId().toString());
            if (!i.variantTitle().isBlank()) tag(x, "g:item_group_id", i.productId().toString());
            tag(x, "title", cut(title(i), 150));
            tag(x, "description", cut(fallback(plain(i.description()), i.name()), 5000));
            tag(x, "link", url(base, i));
            if (!i.images().isEmpty()) {
                tag(x, "g:image_link", base + i.images().getFirst());
                for (String img : i.images().subList(1, i.images().size())) tag(x, "g:additional_image_link", base + img);
            }
            tag(x, "g:availability", i.available() ? "in_stock" : "out_of_stock");
            if (i.regularPrice() != null) {
                tag(x, "g:price", money(i.regularPrice(), i.currency()));
                tag(x, "g:sale_price", money(i.price(), i.currency()));
            } else {
                tag(x, "g:price", money(i.price(), i.currency()));
            }
            tag(x, "g:condition", "new");
            if (i.brand() != null) tag(x, "g:brand", i.brand());
            if (i.ean() != null) tag(x, "g:gtin", i.ean());
            if (i.sku() != null) tag(x, "g:mpn", i.sku());
            if (i.ean() == null && (i.brand() == null || i.sku() == null)) tag(x, "g:identifier_exists", "no");
            if (!i.categoryPath().isEmpty()) tag(x, "g:product_type", String.join(" > ", i.categoryPath()));
            String color = option(i.options(), "kolor", "color", "barwa");
            String size = option(i.options(), "rozmiar", "size");
            if (color != null) tag(x, "g:color", color);
            if (size != null) tag(x, "g:size", size);
            if (i.weightGrams() != null && i.weightGrams() > 0) tag(x, "g:shipping_weight", kg(i.weightGrams()) + " kg");
            x.append("</item>\n");
        }
        return x.append("</channel>\n</rss>\n").toString();
    }

    static String ceneo(String base, List<FeedItem> items) {
        StringBuilder x = new StringBuilder(64 + items.size() * 700);
        x.append("<?xml version=\"1.0\" encoding=\"UTF-8\"?>\n<offers xmlns:xsi=\"http://www.w3.org/2001/XMLSchema-instance\" version=\"1\">\n");
        for (FeedItem i : items) {
            if (!i.available()) continue; // Ceneo lists only what can be bought
            x.append("<o id=\"").append(esc(i.variantId().toString())).append("\" url=\"").append(esc(url(base, i)))
                    .append("\" price=\"").append(amount(i.price())).append("\" avail=\"1\"");
            if (i.stock() != null) x.append(" stock=\"").append(Math.max(0, i.stock())).append('"');
            if (i.weightGrams() != null && i.weightGrams() > 0) x.append(" weight=\"").append(kg(i.weightGrams())).append('"');
            x.append(">\n");
            cdata(x, "cat", i.categoryPath().isEmpty() ? "Inne" : String.join("/", i.categoryPath()));
            cdata(x, "name", cut(title(i), 255));
            if (!i.images().isEmpty()) {
                x.append("<imgs><main url=\"").append(esc(base + i.images().getFirst())).append("\"/>");
                for (String img : i.images().subList(1, i.images().size())) x.append("<i url=\"").append(esc(base + img)).append("\"/>");
                x.append("</imgs>\n");
            }
            cdata(x, "desc", cut(fallback(plain(i.description()), i.name()), 5000));
            x.append("<attrs>");
            if (i.brand() != null) attr(x, "Producent", i.brand());
            if (i.ean() != null) attr(x, "EAN", i.ean());
            if (i.sku() != null) attr(x, "Kod_producenta", i.sku());
            i.options().forEach((k, v) -> attr(x, k, v));
            x.append("</attrs>\n</o>\n");
        }
        return x.append("</offers>\n").toString();
    }

    private static String title(FeedItem i) {
        return i.variantTitle().isBlank() ? i.name() : i.name() + " - " + i.variantTitle();
    }

    private static String url(String base, FeedItem i) {
        return base + "/produkt/" + i.slug() + (i.variantTitle().isBlank() ? "" : "?wariant=" + i.variantId());
    }

    private static String option(Map<String, String> options, String... names) {
        for (var e : options.entrySet()) {
            for (String n : names) if (e.getKey().toLowerCase(Locale.ROOT).equals(n)) return e.getValue();
        }
        return null;
    }

    static String money(long minor, String currency) {
        return amount(minor) + " " + currency;
    }

    static String amount(long minor) {
        return String.format(Locale.ROOT, "%d.%02d", minor / 100, Math.abs(minor % 100));
    }

    private static String kg(int grams) {
        return String.format(Locale.ROOT, "%.3f", grams / 1000.0).replaceAll("0+$", "").replaceAll("\\.$", "");
    }

    private static final Pattern LINK = Pattern.compile("\\[([^\\]]*)]\\([^)]*\\)");
    private static final Pattern MARKS = Pattern.compile("(\\*\\*|\\*|^#{1,6}\\s+|^[-*]\\s+|^\\d+\\.\\s+|^---$)", Pattern.MULTILINE);
    /** Characters XML 1.0 does not allow (a feed with one is rejected whole). */
    private static final Pattern INVALID_XML = Pattern.compile("[^\\u0009\\u000A\\u000D\\u0020-\\uD7FF\\uE000-\\uFFFD]");

    /** The product's description (Markdown subset) as plain text. */
    static String plain(String markdown) {
        if (markdown == null) return "";
        String t = LINK.matcher(markdown).replaceAll("$1");
        t = MARKS.matcher(t).replaceAll("");
        return t.replaceAll("\\n{3,}", "\n\n").strip();
    }

    private static String fallback(String text, String other) {
        return text == null || text.isBlank() ? other : text;
    }

    private static String cut(String s, int max) {
        return s.length() <= max ? s : s.substring(0, max - 1).strip() + "…";
    }

    static String esc(String s) {
        return INVALID_XML.matcher(s).replaceAll("").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
                .replace("\"", "&quot;").replace("'", "&apos;");
    }

    private static void tag(StringBuilder x, String name, String value) {
        x.append('<').append(name).append('>').append(esc(value)).append("</").append(name).append(">\n");
    }

    private static void cdata(StringBuilder x, String name, String value) {
        String safe = INVALID_XML.matcher(value).replaceAll("").replace("]]>", "]]]]><![CDATA[>");
        x.append('<').append(name).append("><![CDATA[").append(safe).append("]]></").append(name).append(">\n");
    }

    private static void attr(StringBuilder x, String name, String value) {
        String safe = INVALID_XML.matcher(value).replaceAll("").replace("]]>", "]]]]><![CDATA[>");
        x.append("<a name=\"").append(esc(name)).append("\"><![CDATA[").append(safe).append("]]></a>");
    }
}
