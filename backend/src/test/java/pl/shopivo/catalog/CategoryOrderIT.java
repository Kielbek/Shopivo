package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.StreamSupport;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** Category order of one level: whole level only, other stores' categories rejected. */
class CategoryOrderIT extends IntegrationTest {

    private String create(ApiClient owner, String t, String name, String parent) {
        Map<String, Object> in = new HashMap<>(Map.of("name", name, "visible", true, "version", 0));
        if (parent != null) in.put("parentId", parent);
        var r = owner.post("/api/v1/tenants/" + t + "/categories", in);
        assertThat(r.status()).as(r.body()).isEqualTo(201);
        return r.json().get("id").asString();
    }

    @Test
    void reordersOneLevel() {
        ApiClient owner = registeredUser(uniqueEmail("kolejnosc"));
        String t = createStore(owner, "Kolejność", uniqueSlug("kolejnosc"));
        String a = create(owner, t, "Alfa", null);
        String b = create(owner, t, "Beta", null);
        String c = create(owner, t, "Gamma", null);
        String child = create(owner, t, "Alfa 1", a);
        String url = "/api/v1/tenants/" + t + "/categories/order";

        var r = owner.put(url, Map.of("ids", List.of(c, a, b)));
        assertThat(r.status()).as(r.body()).isEqualTo(200);
        List<String> roots = StreamSupport.stream(r.json().spliterator(), false).filter(n -> n.get("parentId").isNull())
                .map(n -> n.get("name").asString()).toList();
        assertThat(roots).containsExactly("Gamma", "Alfa", "Beta");

        // Partial level, a category from another level, or another store's category: rejected
        assertThat(owner.put(url, Map.of("ids", List.of(a, b))).status()).isEqualTo(422);
        assertThat(owner.put(url, Map.of("ids", List.of(a, b, child))).status()).isEqualTo(422);
        ApiClient other = registeredUser(uniqueEmail("kolejnosc-obcy"));
        String t2 = createStore(other, "Obcy", uniqueSlug("kolejnosc-obcy"));
        String foreign = create(other, t2, "Obca", null);
        assertThat(owner.put(url, Map.of("ids", List.of(c, a, foreign))).status()).isEqualTo(422);
        assertThat(other.put(url, Map.of("ids", List.of(a, b, c))).status()).isIn(403, 404);
    }
}
