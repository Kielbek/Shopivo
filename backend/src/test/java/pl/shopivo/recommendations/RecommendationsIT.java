package pl.shopivo.recommendations;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Recommendations computed from real orders, reviews-free store data and stock movements. */
class RecommendationsIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t;
    }

    record Res(int status, JsonNode json) {
    }

    private String host;

    private Res sf(String method, String path, String cart, Object body) throws Exception {
        var b = (method.equals("GET") ? get("/api/v1/storefront" + path) : post("/api/v1/storefront" + path)).header("Host", host);
        if (cart != null) b.header("X-Cart-Token", cart);
        if (body != null) b.contentType(MediaType.APPLICATION_JSON).content(jsonMapper.writeValueAsString(body));
        MockHttpServletResponse r = mvc.perform(b.with(req -> {
            req.setRemoteAddr("198.51.100." + (int) (Math.random() * 250 + 1));
            return req;
        })).andReturn().getResponse();
        String content = r.getContentAsString(java.nio.charset.StandardCharsets.UTF_8);
        return new Res(r.getStatus(), content.isBlank() ? null : jsonMapper.readTree(content));
    }

    private static List<String> names(JsonNode cards) {
        List<String> out = new ArrayList<>();
        cards.forEach(c -> out.add(c.get("name").asString()));
        return out;
    }

    record P(String id, String variant) {
    }

    private P product(ApiClient owner, String t, String name, long price, Long compareAt, String category, Integer stock) {
        Map<String, Object> v = new HashMap<>(Map.of("optionValues", Map.of(), "sku", name.substring(0, 3).toUpperCase() + price, "priceMinor", price,
                "trackInventory", stock != null, "allowBackorder", false, "initialStock", stock == null ? 0 : stock));
        if (compareAt != null) v.put("compareAtMinor", compareAt);
        var json = owner.post(base(t) + "/products", Map.of("name", name, "status", "ACTIVE", "categoryIds", List.of(category),
                "variants", List.of(v), "version", 0)).json();
        return new P(json.get("id").asString(), json.get("variants").get(0).get("id").asString());
    }

    private String order(List<P> items, String email) throws Exception {
        String cart = sf("POST", "/cart", null, null).json().get("token").asString();
        for (P p : items) sf("POST", "/cart/items", cart, Map.of("variantId", p.variant(), "quantity", 1));
        String shipping = sf("GET", "/checkout/options", null, null).json().get("shippingMethods").get(0).get("id").asString();
        Map<String, Object> c = new HashMap<>(Map.of("email", email, "firstName", "Ola", "lastName", "Kupująca", "paymentMethod", "COD",
                "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola K", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL")));
        var placed = sf("POST", "/checkout", cart, c);
        assertThat(placed.status()).as(String.valueOf(placed.json())).isEqualTo(201);
        return email;
    }

    @Test
    void anEmptyListIsNotCachedSoTheFirstProductsShowUpAtOnce() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("pusty"));
        String slug = uniqueSlug("pusty");
        host = slug + ".shopivo.test";
        String t = createStore(owner, "Pusty", slug);
        String toys = owner.post(base(t) + "/categories", Map.of("name", "Zabawki", "visible", true, "version", 0)).json().get("id").asString();
        String books = owner.post(base(t) + "/categories", Map.of("name", "Książki", "visible", true, "version", 0)).json().get("id").asString();
        product(owner, t, "Klocki", 1000, null, toys, null);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        // An empty category: the empty answer must not be remembered
        assertThat(sf("GET", "/collections/bestsellery?kategoria=ksiazki", null, null).json().size()).isZero();
        assertThat(sf("GET", "/collections/nowosci?kategoria=ksiazki", null, null).json().size()).isZero();

        product(owner, t, "Bajki", 2000, null, books, null);
        assertThat(names(sf("GET", "/collections/bestsellery?kategoria=ksiazki", null, null).json())).containsExactly("Bajki");
        assertThat(names(sf("GET", "/collections/nowosci?kategoria=ksiazki", null, null).json())).containsExactly("Bajki");
    }

    @Test
    void listsAndProductSuggestionsComeFromTheStoresOwnOrders() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("polecane"));
        String slug = uniqueSlug("polecane");
        host = slug + ".shopivo.test";
        String t = createStore(owner, "Polecane", slug);
        String kitchen = owner.post(base(t) + "/categories", Map.of("name", "Kuchnia", "visible", true, "version", 0)).json().get("id").asString();
        String home = owner.post(base(t) + "/categories", Map.of("name", "Dom", "visible", true, "version", 0)).json().get("id").asString();
        P mug = product(owner, t, "Kubek", 5000, null, kitchen, null);
        P plate = product(owner, t, "Talerz", 5500, null, kitchen, null);
        P bowl = product(owner, t, "Misa", 6000, null, kitchen, null);
        P candle = product(owner, t, "Świeca", 3000, null, home, null);
        P blanket = product(owner, t, "Koc", 20000, 25000L, home, null);
        P vase = product(owner, t, "Wazon", 9000, null, home, 2);
        P lamp = product(owner, t, "Lampa", 15000, null, home, 0);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // A store without orders still gets a non-empty bestseller list (newest products), but no fake deals
        assertThat(sf("GET", "/collections/bestsellery?limit=3", null, null).json().size()).isEqualTo(3);

        order(List.of(mug, plate), uniqueEmail("k1"));
        order(List.of(mug, plate), uniqueEmail("k2"));
        order(List.of(mug, candle), uniqueEmail("k3"));
        order(List.of(mug), uniqueEmail("k4"));
        // A big cancelled order must not count
        String cancelled = uniqueEmail("anul");
        order(List.of(bowl, bowl, candle), cancelled);
        String orderId = owner.get(base(t) + "/orders?q=" + cancelled).json().get("items").get(0).get("id").asString();
        long v = owner.get(base(t) + "/orders/" + orderId).json().get("version").asLong();
        assertThat(owner.post(base(t) + "/orders/" + orderId + "/status", Map.of("status", "CANCELED", "version", v)).status()).isEqualTo(200);

        // The lamp comes back in stock
        owner.post(base(t) + "/inventory/" + lamp.variant() + "/adjust", Map.of("mode", "DELTA", "quantity", 5, "reason", "RECEIPT"));

        List<String> best = names(sf("GET", "/collections/bestsellery?limit=4", null, null).json());
        assertThat(best.subList(0, 2)).containsExactly("Kubek", "Talerz");
        assertThat(best.indexOf("Misa")).as("cancelled orders do not count").isNotEqualTo(2);
        assertThat(names(sf("GET", "/collections/bestsellery?kategoria=dom&limit=2", null, null).json()).getFirst()).isEqualTo("Świeca");

        assertThat(names(sf("GET", "/collections/promocje", null, null).json())).containsExactly("Koc");
        assertThat(names(sf("GET", "/collections/koncowki", null, null).json())).containsExactly("Wazon");
        assertThat(names(sf("GET", "/collections/wracaja", null, null).json())).containsExactly("Lampa");
        assertThat(sf("GET", "/collections/najlepiej-oceniane", null, null).json().size()).as("padded with newest").isPositive();
        assertThat(sf("GET", "/collections/cokolwiek", null, null).status()).isEqualTo(404);
        assertThat(sf("GET", "/collections/promocje?kategoria=nie-ma", null, null).status()).isEqualTo(404);

        // Bought together: the plate twice, the candle once; the product itself never
        List<String> together = names(sf("GET", "/products/kubek/bought-together?limit=3", null, null).json());
        assertThat(together).as("only real pairs, never padded").containsExactly("Talerz", "Świeca");
        assertThat(sf("GET", "/products/koc/bought-together", null, null).json().size()).isZero();
        // Similar: same category and close price first
        List<String> similar = names(sf("GET", "/products/talerz/similar?limit=2", null, null).json());
        assertThat(similar).containsExactlyInAnyOrder("Kubek", "Misa");

        // Cart: 50 zł missing to free delivery, mug in the cart → the plate (bought together, 55 zł) closes the gap
        var cart = sf("GET", "/recommendations/cart?ids=" + mug.id() + "&brakuje=5000&limit=3", null, null).json();
        assertThat(cart.get(0).get("name").asString()).isEqualTo("Talerz");
        assertThat(names(cart)).doesNotContain("Kubek");
        assertThat(sf("GET", "/recommendations/cart?brakuje=-1", null, null).status()).isEqualTo(422);
    }

    @Test
    void merchantPicksRelatedProductsAndExcludesProductsFromRecommendations() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("reczne"));
        String slug = uniqueSlug("reczne");
        host = slug + ".shopivo.test";
        String t = createStore(owner, "Ręczne", slug);
        String kitchen = owner.post(base(t) + "/categories", Map.of("name", "Kuchnia", "visible", true, "version", 0)).json().get("id").asString();
        String garden = owner.post(base(t) + "/categories", Map.of("name", "Ogród", "visible", true, "version", 0)).json().get("id").asString();
        P mug = product(owner, t, "Kubek", 5000, null, kitchen, null);
        P plate = product(owner, t, "Talerz", 5500, null, kitchen, null);
        P bowl = product(owner, t, "Misa", 6000, null, kitchen, null);
        P spade = product(owner, t, "Łopatka", 4000, null, garden, null);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        String rec = base(t) + "/products/" + mug.id() + "/recommendations";

        var initial = owner.get(rec).json();
        assertThat(initial.get("excluded").asBoolean()).isFalse();
        assertThat(initial.get("related").size()).isZero();
        // Without a hand pick the same category comes first; the garden product only pads the end of the list
        assertThat(names(sf("GET", "/products/kubek/similar?limit=2", null, null).json())).containsExactlyInAnyOrder("Talerz", "Misa");

        // Hand-picked: an unrelated product (other category) comes first; the product itself is ignored
        var saved = owner.put(rec, Map.of("excluded", false, "relatedIds", List.of(spade.id(), mug.id())));
        assertThat(saved.status()).as(saved.body()).isEqualTo(200);
        assertThat(saved.json().get("related").get(0).get("name").asString()).isEqualTo("Łopatka");
        assertThat(saved.json().get("related").size()).isEqualTo(1);
        assertThat(names(sf("GET", "/products/kubek/similar?limit=4", null, null).json()).getFirst()).isEqualTo("Łopatka");
        var cart = sf("GET", "/recommendations/cart?ids=" + mug.id(), null, null).json();
        assertThat(names(cart).getFirst()).isEqualTo("Łopatka");

        // Excluded products disappear from every automatic list
        assertThat(owner.put(base(t) + "/products/" + bowl.id() + "/recommendations", Map.of("excluded", true)).status()).isEqualTo(200);
        assertThat(names(sf("GET", "/collections/bestsellery?limit=10", null, null).json())).doesNotContain("Misa").contains("Talerz");
        assertThat(names(sf("GET", "/collections/nowosci?limit=10", null, null).json())).doesNotContain("Misa");
        assertThat(names(sf("GET", "/products/talerz/similar?limit=4", null, null).json())).doesNotContain("Misa");
        assertThat(names(sf("GET", "/recommendations/cart?ids=" + plate.id(), null, null).json())).doesNotContain("Misa");
        // ...but the product page itself still works
        assertThat(sf("GET", "/products/misa/similar", null, null).status()).isEqualTo(200);

        // Limits and tenancy
        assertThat(owner.put(rec, Map.of("relatedIds", List.of(java.util.UUID.randomUUID().toString()))).status()).isEqualTo(404);
        ApiClient other = registeredUser(uniqueEmail("obcy-rek"));
        String t2 = createStore(other, "Obcy", uniqueSlug("obcy-rek"));
        String foreign = product(other, t2, "Obcy produkt", 1000, null,
                other.post(base(t2) + "/categories", Map.of("name", "X", "visible", true, "version", 0)).json().get("id").asString(), null).id();
        assertThat(owner.put(rec, Map.of("relatedIds", List.of(foreign))).status()).as("another store's product").isEqualTo(404);
        assertThat(other.get(rec).status()).isIn(403, 404);
        assertThat(other.get(base(t2) + "/products/" + mug.id() + "/recommendations").status()).isEqualTo(404);
    }

    @Test
    void ordersAddedFromRecommendationsAreCountedPerSource() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("polecenia"));
        String slug = uniqueSlug("polecenia");
        host = slug + ".shopivo.test";
        String t = createStore(owner, "Polecenia", slug);
        String kitchen = owner.post(base(t) + "/categories", Map.of("name", "Kuchnia", "visible", true, "version", 0)).json().get("id").asString();
        P mug = product(owner, t, "Kubek", 1000, null, kitchen, null);
        P plate = product(owner, t, "Talerz", 2000, null, kitchen, null);
        P bowl = product(owner, t, "Misa", 3000, null, kitchen, null);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);
        String today = java.time.LocalDate.now(java.time.ZoneId.of("Europe/Warsaw")).toString();
        String stats = base(t) + "/analytics/products?from=" + today + "&to=" + today;
        assertThat(owner.get(stats).json().get("recommended").get("orders").asLong()).isZero();

        // An order without recommendations does not count
        order(List.of(mug), uniqueEmail("bez"));

        String cart = sf("POST", "/cart", null, null).json().get("token").asString();
        assertThat(sf("POST", "/cart/items", cart, Map.of("variantId", plate.variant(), "quantity", 1, "source", "INNE")).status()).isEqualTo(400);
        sf("POST", "/cart/items", cart, Map.of("variantId", mug.variant(), "quantity", 1));
        sf("POST", "/cart/items", cart, Map.of("variantId", plate.variant(), "quantity", 1, "source", "SIMILAR"));
        // Added again from its own page: still from the recommendation
        sf("POST", "/cart/items", cart, Map.of("variantId", plate.variant(), "quantity", 1));
        sf("POST", "/cart/items", cart, Map.of("variantId", bowl.variant(), "quantity", 1, "source", "CART"));
        String shipping = sf("GET", "/checkout/options", null, null).json().get("shippingMethods").get(0).get("id").asString();
        var placed = sf("POST", "/checkout", cart, new HashMap<>(Map.of("email", uniqueEmail("z"), "firstName", "Ola", "lastName", "Kupująca",
                "paymentMethod", "COD", "shippingMethodId", shipping, "termsAccepted", true, "marketingConsent", false,
                "shippingAddress", Map.of("name", "Ola K", "line1", "ul. Polna 1", "postalCode", "00-001", "city", "Warszawa", "countryCode", "PL"))));
        assertThat(placed.status()).as(String.valueOf(placed.json())).isEqualTo(201);

        JsonNode report = owner.get(stats).json();
        JsonNode s = report.get("recommended");
        assertThat(s.get("orders").asLong()).isEqualTo(1);
        assertThat(s.get("units").asLong()).isEqualTo(3);
        assertThat(s.get("revenueMinor").asLong()).isEqualTo(2 * 2000 + 3000);
        assertThat(report.get("totals").get("revenueMinor").asLong()).isEqualTo(1000 + 1000 + 2 * 2000 + 3000);
        Map<String, Long> bySource = new HashMap<>();
        s.get("bySource").forEach(x -> bySource.put(x.get("source").asString(), x.get("revenueMinor").asLong()));
        assertThat(bySource).containsExactlyInAnyOrderEntriesOf(Map.of("SIMILAR", 4000L, "CART", 3000L));

        // Shown and clicked recommendations (the shop script's beacon): counted per kind, bots and unknown kinds ignored
        String browser = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36";
        for (int i = 0; i < 4; i++) recHit(browser, "rec_view", "SIMILAR");
        recHit(browser, "rec_click", "SIMILAR");
        recHit(browser, "rec_view", "TOGETHER");
        recHit(browser, "rec_view", "RECENT");
        recHit(browser, "rec_click", "FOR_YOU");
        recHit(browser, "rec_view", "INNE");
        recHit("Googlebot/2.1 (+http://www.google.com/bot.html)", "rec_view", "SIMILAR");
        JsonNode shown = owner.get(stats).json().get("recommended");
        assertThat(shown.get("views").asLong()).isEqualTo(6);
        assertThat(shown.get("clicks").asLong()).isEqualTo(2);
        Map<String, String> perKind = new HashMap<>();
        shown.get("bySource").forEach(x -> perKind.put(x.get("source").asString(),
                x.get("views").asLong() + "/" + x.get("clicks").asLong() + "/" + x.get("revenueMinor").asLong()));
        assertThat(perKind).containsExactlyInAnyOrderEntriesOf(Map.of("SIMILAR", "4/1/4000", "TOGETHER", "1/0/0", "CART", "0/0/3000",
                "RECENT", "1/0/0", "FOR_YOU", "0/1/0"));

        // „Dla Ciebie” and „Ostatnio oglądane” are kinds of recommendation for a cart line too
        String next = sf("POST", "/cart", null, null).json().get("token").asString();
        assertThat(sf("POST", "/cart/items", next, Map.of("variantId", mug.variant(), "quantity", 1, "source", "FOR_YOU")).status()).isEqualTo(200);
        assertThat(sf("POST", "/cart/items", next, Map.of("variantId", bowl.variant(), "quantity", 1, "source", "RECENT")).status()).isEqualTo(200);
    }

    private void recHit(String ua, String event, String kind) throws Exception {
        int status = mvc.perform(post("/api/v1/storefront/visits").header("Host", host).header("User-Agent", ua)
                .contentType(MediaType.APPLICATION_JSON)
                .content(jsonMapper.writeValueAsString(Map.of("event", event, "type", "product", "path", "/produkt/x", "rec", kind)))
                .with(req -> {
                    req.setRemoteAddr("203.0.113.7");
                    return req;
                })).andReturn().getResponse().getStatus();
        assertThat(status).isEqualTo(204);
    }

    @Test
    void catalogueFiltersDiscountOrderSearchAndForYou() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("filtry"));
        String slug = uniqueSlug("filtry");
        host = slug + ".shopivo.test";
        String t = createStore(owner, "Filtry", slug);
        String kitchen = owner.post(base(t) + "/categories", Map.of("name", "Kuchnia", "visible", true, "version", 0)).json().get("id").asString();
        P mug = product(owner, t, "Kubek", 1000, null, kitchen, null);
        P plate = product(owner, t, "Talerz", 2000, 4000L, kitchen, null);
        product(owner, t, "Misa", 3000, 3300L, kitchen, null);
        product(owner, t, "Łopatka", 4000, null, kitchen, 0);
        String garden = owner.post(base(t) + "/categories", Map.of("name", "Ogród", "visible", true, "version", 0)).json().get("id").asString();
        P can = product(owner, t, "Konewka", 2500, null, garden, null);
        product(owner, t, "Doniczka", 1500, null, garden, null);
        var brand = owner.post(base(t) + "/brands", Map.of("name", "Ceramika Nowak")).json();
        var mugJson = owner.get(base(t) + "/products/" + mug.id()).json();
        Map<String, Object> update = jsonMapper.convertValue(mugJson, Map.class);
        update.put("brandId", brand.get("id").asString());
        assertThat(owner.put(base(t) + "/products/" + mug.id(), update).status()).isEqualTo(200);
        owner.post(base(t) + "/shipping-methods", Map.of("name", "Kurier", "type", "COURIER", "priceMinor", 1000, "active", true, "version", 0));
        owner.put(base(t) + "/payment-settings", Map.of("bankTransferEnabled", false, "codEnabled", true, "codFeeMinor", 0,
                "unpaidCancelDays", 7, "version", -1));
        publishStore(owner, t);

        // Price range: the price the customer sees on the card
        JsonNode ranged = sf("GET", "/products?cena_od=1500&cena_do=3500", null, null).json().get("items");
        assertThat(ranged.size()).isPositive();
        ranged.forEach(c -> assertThat(c.get("priceMinor").asLong()).isBetween(1500L, 3500L));
        assertThat(sf("GET", "/products?cena_od=-1", null, null).status()).isEqualTo(422);
        // Only available: the sold-out spade is listed by default, not with dostepne
        assertThat(names(sf("GET", "/products?size=48", null, null).json().get("items"))).contains("Łopatka");
        assertThat(names(sf("GET", "/products?dostepne=true", null, null).json().get("items"))).doesNotContain("Łopatka").contains("Kubek");
        // Brand and search by brand or SKU
        assertThat(names(sf("GET", "/products?marka=" + brand.get("slug").asString(), null, null).json().get("items"))).containsExactly("Kubek");
        assertThat(names(sf("GET", "/products?q=nowak", null, null).json().get("items"))).containsExactly("Kubek");
        // Brands of the filter: only those with products on sale (an empty brand is left out)
        owner.post(base(t) + "/brands", Map.of("name", "Pusta marka"));
        JsonNode brands = sf("GET", "/brands", null, null).json();
        assertThat(brands.size()).isEqualTo(1);
        assertThat(brands.get(0).get("name").asString()).isEqualTo("Ceramika Nowak");
        assertThat(brands.get(0).get("slug").asString()).isEqualTo(brand.get("slug").asString());
        assertThat(names(sf("GET", "/products?q=mis3000", null, null).json().get("items"))).containsExactly("Misa");
        // On sale, the biggest discount first (Talerz −50%, Misa −9%)
        assertThat(names(sf("GET", "/products?promocje=true&sort=DISCOUNT", null, null).json().get("items"))).containsExactly("Talerz", "Misa");

        // „Dla Ciebie”: bought together with the favourite first, the favourite itself never
        order(List.of(mug, plate), uniqueEmail("d1"));
        List<String> forYou = names(sf("GET", "/recommendations/for-you?ids=" + mug.id() + "&limit=3", null, null).json());
        assertThat(forYou).first().isEqualTo("Talerz");
        assertThat(forYou).doesNotContain("Kubek", "Łopatka");
        // Recently viewed only: products from the viewed one's category first, the viewed product itself not among them
        List<String> fromViewed = names(sf("GET", "/recommendations/for-you?viewed=" + can.id() + "&limit=3", null, null).json());
        assertThat(fromViewed).first().isEqualTo("Doniczka");
        assertThat(fromViewed).doesNotContain("Konewka");
        // The cart and favourites weigh more than a view: bought together with the mug still leads
        assertThat(names(sf("GET", "/recommendations/for-you?ids=" + mug.id() + "&viewed=" + can.id() + "&limit=4", null, null).json()))
                .first().isEqualTo("Talerz");
        assertThat(sf("GET", "/recommendations/for-you?viewed=" + String.join(",", java.util.Collections.nCopies(21, can.id().toString())), null, null)
                .status()).isEqualTo(422);
        // Without signals: the bestsellers
        assertThat(names(sf("GET", "/recommendations/for-you?limit=2", null, null).json())).containsAnyOf("Kubek", "Talerz");
    }
}
