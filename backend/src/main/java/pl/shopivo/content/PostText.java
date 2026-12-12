package pl.shopivo.content;

import java.util.LinkedHashSet;
import java.util.Set;
import java.util.UUID;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Helpers for the Markdown subset of posts: plain text for excerpts and reading time, and the photos and products the
 * text refers to ({@code ![opis](image:<id> "podpis")}, {@code [[produkt:<id>]]}).
 */
public final class PostText {

    static final Pattern IMAGE = Pattern.compile("^!\\[[^\\]\\n]*]\\(image:([0-9a-fA-F-]{36})(?:\\s+\"[^\"\\n]*\")?\\)(?:\\{szeroko\\})?\\s*$",
            Pattern.MULTILINE);
    static final Pattern PRODUCT = Pattern.compile("^\\[\\[produkt:([0-9a-fA-F-]{36})]]\\s*$", Pattern.MULTILINE);
    private static final int WORDS_PER_MINUTE = 200;

    private PostText() {
    }

    public static Set<UUID> images(String body) {
        return ids(IMAGE, body);
    }

    public static Set<UUID> products(String body) {
        return ids(PRODUCT, body);
    }

    private static Set<UUID> ids(Pattern p, String body) {
        Set<UUID> out = new LinkedHashSet<>();
        if (body == null) return out;
        Matcher m = p.matcher(body);
        while (m.find()) {
            try {
                out.add(UUID.fromString(m.group(1)));
            } catch (IllegalArgumentException ignored) {
                // not an id — stays plain text in the store
            }
        }
        return out;
    }

    /** The text without Markdown marks, photos and product cards. */
    public static String plain(String body, int max) {
        if (body == null) return "";
        String t = IMAGE.matcher(body).replaceAll("");
        t = PRODUCT.matcher(t).replaceAll("");
        t = t.replaceAll("(?m)^#{1,3}\\s+", "")
                .replaceAll("(?m)^>\\s?", "")
                .replaceAll("(?m)^-{3,}\\s*$", "")
                .replaceAll("\\[([^\\]]+)]\\([^)]*\\)", "$1")
                .replaceAll("\\*\\*?([^*]+)\\*\\*?", "$1")
                .replaceAll("(?m)^\\s*([-*•]|\\d+[.)])\\s+", "")
                .replaceAll("\\s+", " ").strip();
        if (t.length() <= max) return t;
        String cut = t.substring(0, max - 1);
        int space = cut.lastIndexOf(' ');
        return (space > max / 2 ? cut.substring(0, space) : cut).stripTrailing() + "…";
    }

    /** Minutes to read (at least one). */
    public static int readingMinutes(String body) {
        String t = plain(body, Integer.MAX_VALUE);
        if (t.isEmpty()) return 1;
        int words = t.split(" ").length;
        return Math.max(1, Math.round(words / (float) WORDS_PER_MINUTE));
    }
}
