package pl.shopivo.analytics;

import java.net.URI;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Where a visit came from, worked out from the page the visitor first opened (UTM tags, Google Ads click id) and the
 * address of the page before it (referrer). Pure functions; the categories are what the panel groups by.
 */
public final class TrafficSource {

    public enum Kind { DIRECT, SEARCH, SOCIAL, EMAIL, ADS, REFERRAL }

    public enum Device { DESKTOP, MOBILE, TABLET }

    public record Source(Kind kind, String name, String campaign) {
    }

    private static final Map<String, String> SEARCH = new LinkedHashMap<>();
    private static final Map<String, String> SOCIAL = new LinkedHashMap<>();

    static {
        SEARCH.put("google.", "Google");
        SEARCH.put("bing.com", "Bing");
        SEARCH.put("duckduckgo.com", "DuckDuckGo");
        SEARCH.put("search.yahoo.", "Yahoo");
        SEARCH.put("yandex.", "Yandex");
        SEARCH.put("ecosia.org", "Ecosia");
        SEARCH.put("search.brave.com", "Brave");
        SEARCH.put("szukaj.onet.pl", "Onet");
        SEARCH.put("szukaj.wp.pl", "WP");
        SOCIAL.put("facebook.com", "Facebook");
        SOCIAL.put("fb.com", "Facebook");
        SOCIAL.put("messenger.com", "Facebook");
        SOCIAL.put("instagram.com", "Instagram");
        SOCIAL.put("tiktok.com", "TikTok");
        SOCIAL.put("pinterest.", "Pinterest");
        SOCIAL.put("pin.it", "Pinterest");
        SOCIAL.put("youtube.com", "YouTube");
        SOCIAL.put("youtu.be", "YouTube");
        SOCIAL.put("t.co", "X");
        SOCIAL.put("twitter.com", "X");
        SOCIAL.put("x.com", "X");
        SOCIAL.put("linkedin.com", "LinkedIn");
        SOCIAL.put("lnkd.in", "LinkedIn");
        SOCIAL.put("whatsapp.com", "WhatsApp");
        SOCIAL.put("wa.me", "WhatsApp");
        SOCIAL.put("reddit.com", "Reddit");
        SOCIAL.put("threads.net", "Threads");
        SOCIAL.put("snapchat.com", "Snapchat");
        SOCIAL.put("wykop.pl", "Wykop");
    }

    private static final Pattern PAID = Pattern.compile("cpc|ppc|paid.*|.*ads?|display|cpm|retargeting");
    private static final Pattern BOT = Pattern.compile(
            "(?i)bot|crawl|spider|slurp|headless|lighthouse|pagespeed|preview|facebookexternalhit|python|curl|wget|java/|go-http|okhttp|phantom|scrapy|httpclient|monitor|uptime");

    private TrafficSource() {
    }

    /** {@code landing}: address of the first page (path with query is enough); {@code referrer}: the page before it; {@code ownHost}: the store's host. */
    public static Source classify(String landing, String referrer, String ownHost) {
        Map<String, String> q = query(landing);
        String utmSource = clean(q.get("utm_source"), 80);
        String medium = clean(q.get("utm_medium"), 40);
        String campaign = clean(q.get("utm_campaign"), 120);
        String host = host(referrer);
        if (host != null && ownHost != null && (host.equals(ownHost.toLowerCase(Locale.ROOT)) || host.equals("www." + ownHost.toLowerCase(Locale.ROOT)))) {
            host = null;
        }
        String medLower = medium == null ? "" : medium.toLowerCase(Locale.ROOT);
        String known = host == null ? null : known(host);
        if (q.containsKey("gclid") || q.containsKey("gbraid") || q.containsKey("wbraid") || (!medLower.isEmpty() && PAID.matcher(medLower).matches())) {
            return new Source(Kind.ADS, utmSource != null ? utmSource : q.containsKey("gclid") || q.containsKey("gbraid") || q.containsKey("wbraid") ? "Google Ads" : known, campaign);
        }
        if (medLower.equals("email") || medLower.equals("e-mail") || medLower.equals("newsletter") || "newsletter".equalsIgnoreCase(utmSource)) {
            return new Source(Kind.EMAIL, utmSource != null ? utmSource : "E-mail", campaign);
        }
        if (medLower.equals("social") || medLower.equals("social-media") || medLower.equals("socialmedia")) {
            return new Source(Kind.SOCIAL, utmSource != null ? utmSource : known, campaign);
        }
        if (host != null) {
            for (Map.Entry<String, String> e : SEARCH.entrySet()) {
                if (matches(host, e.getKey())) return new Source(Kind.SEARCH, utmSource != null ? utmSource : e.getValue(), campaign);
            }
            for (Map.Entry<String, String> e : SOCIAL.entrySet()) {
                if (matches(host, e.getKey())) return new Source(Kind.SOCIAL, utmSource != null ? utmSource : e.getValue(), campaign);
            }
            if (host.contains("mail.") || host.startsWith("poczta.") || host.contains("outlook.")) {
                return new Source(Kind.EMAIL, utmSource != null ? utmSource : host, campaign);
            }
            return new Source(Kind.REFERRAL, utmSource != null ? utmSource : clean(host.startsWith("www.") ? host.substring(4) : host, 80), campaign);
        }
        if (utmSource != null) return new Source(Kind.REFERRAL, utmSource, campaign);
        return new Source(Kind.DIRECT, null, campaign);
    }

    private static String known(String host) {
        for (Map.Entry<String, String> e : SEARCH.entrySet()) if (matches(host, e.getKey())) return e.getValue();
        for (Map.Entry<String, String> e : SOCIAL.entrySet()) if (matches(host, e.getKey())) return e.getValue();
        return host.startsWith("www.") ? host.substring(4) : host;
    }

    /** "google." matches www.google.pl, "x.com" matches x.com and m.x.com but not netflix.com. */
    private static boolean matches(String host, String key) {
        if (key.endsWith(".")) return host.startsWith(key) || host.contains("." + key);
        return host.equals(key) || host.endsWith("." + key);
    }

    public static Device device(String userAgent) {
        String ua = userAgent == null ? "" : userAgent;
        if (ua.contains("iPad") || ua.contains("Tablet") || (ua.contains("Android") && !ua.contains("Mobile"))) return Device.TABLET;
        if (ua.contains("Mobi") || ua.contains("iPhone") || ua.contains("Android")) return Device.MOBILE;
        return Device.DESKTOP;
    }

    /** Crawlers, link previews, monitoring and scripts are not visitors. */
    public static boolean isBot(String userAgent) {
        return userAgent == null || userAgent.length() < 20 || BOT.matcher(userAgent).find();
    }

    static String host(String url) {
        if (url == null || url.isBlank() || url.length() > 2000) return null;
        try {
            String h = URI.create(url.trim()).getHost();
            return h == null ? null : h.toLowerCase(Locale.ROOT);
        } catch (IllegalArgumentException e) {
            return null;
        }
    }

    private static Map<String, String> query(String url) {
        Map<String, String> out = new LinkedHashMap<>();
        if (url == null) return out;
        int i = url.indexOf('?');
        if (i < 0) return out;
        String qs = url.substring(i + 1);
        int hash = qs.indexOf('#');
        if (hash >= 0) qs = qs.substring(0, hash);
        for (String part : qs.split("&")) {
            if (part.isEmpty()) continue;
            int eq = part.indexOf('=');
            try {
                String k = URLDecoder.decode(eq < 0 ? part : part.substring(0, eq), StandardCharsets.UTF_8).toLowerCase(Locale.ROOT);
                String v = eq < 0 ? "" : URLDecoder.decode(part.substring(eq + 1), StandardCharsets.UTF_8);
                out.putIfAbsent(k, v);
            } catch (IllegalArgumentException ignored) {
                // a broken escape: skip that parameter
            }
        }
        return out;
    }

    static String clean(String s, int max) {
        if (s == null) return null;
        String t = s.replaceAll("[\\p{Cntrl}]", "").trim();
        if (t.isEmpty()) return null;
        return t.length() > max ? t.substring(0, max) : t;
    }
}
