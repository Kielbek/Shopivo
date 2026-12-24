package pl.shopivo.push;

/** "Chrome · Android"-style name of a browser from its User-Agent, so a user can tell their devices apart. */
final class DeviceLabel {

    private DeviceLabel() {
    }

    static String of(String ua) {
        if (ua == null || ua.isBlank()) return "Przeglądarka";
        String browser = ua.contains("Edg/") ? "Edge"
                : ua.contains("OPR/") ? "Opera"
                : ua.contains("SamsungBrowser") ? "Samsung Internet"
                : ua.contains("Firefox/") || ua.contains("FxiOS") ? "Firefox"
                : ua.contains("Chrome/") || ua.contains("CriOS") ? "Chrome"
                : ua.contains("Safari/") ? "Safari"
                : "Przeglądarka";
        String system = ua.contains("iPhone") ? "iPhone"
                : ua.contains("iPad") ? "iPad"
                : ua.contains("Android") ? "Android"
                : ua.contains("Windows") ? "Windows"
                : ua.contains("Mac OS X") || ua.contains("Macintosh") ? "Mac"
                : ua.contains("CrOS") ? "Chromebook"
                : ua.contains("Linux") ? "Linux"
                : null;
        return system == null ? browser : browser + " · " + system;
    }
}
