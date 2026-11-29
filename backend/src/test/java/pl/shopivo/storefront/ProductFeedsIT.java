package pl.shopivo.storefront;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.io.ByteArrayInputStream;
import java.nio.charset.StandardCharsets;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import javax.xml.parsers.DocumentBuilderFactory;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletResponse;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Product feeds for Google Merchant Center / Meta (google.xml) and Ceneo (ceneo.xml). */
class ProductFeedsIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    private static Map<String, Object> variant(Map<String, String> values, String sku, long price, int stock, String ean) {
        Map<String, Object> v = new HashMap<>();
        v.put("optionValues", values);
        v.put("sku", sku);
        v.put("priceMinor", price);
        v.put("trackInventory", true);
        v.put("allowBackorder", false);
        v.put("initialStock", stock);
        if (ean != null) v.put("ean", ean);
        return v;
    }

    private MockHttpServletResponse feed(String host, String name) throws Exception {
        return mvc.perform(get("/api/v1/storefront/feeds/" + name + ".xml").header("Host", host)).andReturn().getResponse();
    }

    private static Document xml(MockHttpServletResponse r) throws Exception {
        var f = DocumentBuilderFactory.newInstance();
        f.setNamespaceAware(true);
        f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        return f.newDocumentBuilder().parse(new ByteArrayInputStream(r.getContentAsString(StandardCharsets.UTF_8).getBytes(StandardCharsets.UTF_8)));
    }

    private static String g(Element item, String name) {
        NodeList l = item.getElementsByTagNameNS("http://base.google.com/ns/1.0", name);
        return l.getLength() == 0 ? null : l.item(0).getTextContent();
    }

    @Test
    void feedsListWhatCustomersCanBuyWithTodaysPrices() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("feed"));
        String slug = uniqueSlug("feed");
        String host = slug + ".shopivo.test";
        String t = createStore(owner, "Sklep & <Feed>", slug);
        String brand = owner.post(base(t) + "/brands", Map.of("name", "Marka Ł")).json().get("id").asString();
        String root = owner.post(base(t) + "/categories", Map.of("name", "Odzież", "visible", true, "version", 0)).json().get("id").asString();
        String child = owner.post(base(t) + "/categories", Map.of("name", "Koszulki", "parentId", root, "visible", true, "version", 0)).json().get("id").asString();

        Map<String, Object> shirt = new HashMap<>(Map.of("name", "Koszulka <Łódź>", "description", "## Opis\n\n**Bawełna** i [len](https://x.pl).",
                "status", "ACTIVE", "vatRateBps", 2300, "brandId", brand, "categoryIds", List.of(child), "version", 0,
                "options", List.of(Map.of("name", "Rozmiar", "values", List.of("S", "M")))));
        shirt.put("variants", List.of(variant(Map.of("Rozmiar", "S"), "KOS-S", 7900, 4, "5901234123457"), variant(Map.of("Rozmiar", "M"), "KOS-M", 8900, 0, null)));
        assertThat(owner.post(base(t) + "/products", shirt).status()).isEqualTo(201);
        Map<String, Object> draft = new HashMap<>(Map.of("name", "Szkic", "status", "DRAFT", "version", 0));
        draft.put("variants", List.of(variant(Map.of(), "SZ-1", 1000, 5, null)));
        owner.post(base(t) + "/products", draft);
        String later = LocalDateTime.now(ZoneId.of("Europe/Warsaw")).plusHours(3).format(DateTimeFormatter.ofPattern("yyyy-MM-dd'T'HH:mm"));
        Map<String, Object> drop = new HashMap<>(Map.of("name", "Drop", "status", "ACTIVE", "version", 0, "release", Map.of("at", later, "preview", true)));
        drop.put("variants", List.of(variant(Map.of(), "DR-1", 1000, 5, null)));
        owner.post(base(t) + "/products", drop);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0, "unpaidCancelDays", 7, "version", -1));

        assertThat(feed(host, "google").getStatus()).as("unpublished store").isEqualTo(404);
        publishStore(owner, t);

        MockHttpServletResponse google = feed(host, "google");
        assertThat(google.getStatus()).isEqualTo(200);
        assertThat(google.getHeader("Cache-Control")).contains("max-age=1800");
        Document doc = xml(google);
        assertThat(doc.getElementsByTagName("title").item(0).getTextContent()).isEqualTo("Sklep & <Feed>");
        NodeList items = doc.getElementsByTagName("item");
        assertThat(items.getLength()).as("draft and the unreleased drop are left out").isEqualTo(2);
        List<String> titles = new ArrayList<>();
        Element s = null;
        Element m = null;
        for (int i = 0; i < items.getLength(); i++) {
            Element it = (Element) items.item(i);
            String title = it.getElementsByTagName("title").item(0).getTextContent();
            titles.add(title);
            if (title.endsWith("S")) s = it; else m = it;
        }
        assertThat(titles).containsExactlyInAnyOrder("Koszulka <Łódź> - S", "Koszulka <Łódź> - M");
        assertThat(g(s, "price")).isEqualTo("79.00 PLN");
        assertThat(g(s, "availability")).isEqualTo("in_stock");
        assertThat(g(m, "availability")).isEqualTo("out_of_stock");
        assertThat(g(s, "gtin")).isEqualTo("5901234123457");
        assertThat(g(s, "brand")).isEqualTo("Marka Ł");
        assertThat(g(s, "mpn")).isEqualTo("KOS-S");
        assertThat(g(s, "size")).isEqualTo("S");
        assertThat(g(s, "product_type")).isEqualTo("Odzież > Koszulki");
        assertThat(g(s, "item_group_id")).isEqualTo(g(m, "item_group_id"));
        assertThat(s.getElementsByTagName("link").item(0).getTextContent()).isEqualTo("https://" + host + "/produkt/koszulka-lodz?wariant=" + g(s, "id"));
        assertThat(s.getElementsByTagName("description").item(0).getTextContent()).isEqualTo("Opis\n\nBawełna i len.");

        MockHttpServletResponse ceneo = feed(host, "ceneo");
        assertThat(ceneo.getStatus()).isEqualTo(200);
        NodeList offers = xml(ceneo).getElementsByTagName("o");
        assertThat(offers.getLength()).as("Ceneo: only available variants").isEqualTo(1);
        Element o = (Element) offers.item(0);
        assertThat(o.getAttribute("price")).isEqualTo("79.00");
        assertThat(o.getAttribute("stock")).isEqualTo("4");
        assertThat(o.getElementsByTagName("cat").item(0).getTextContent()).isEqualTo("Odzież/Koszulki");
        assertThat(o.getElementsByTagName("name").item(0).getTextContent()).isEqualTo("Koszulka <Łódź> - S");
        assertThat(ceneo.getContentAsString(StandardCharsets.UTF_8)).contains("<a name=\"EAN\"><![CDATA[5901234123457]]></a>");

        assertThat(feed(host, "allegro").getStatus()).isEqualTo(404);
        assertThat(feed("nie-ma-takiego.shopivo.test", "google").getStatus()).isEqualTo(404);
    }
}
