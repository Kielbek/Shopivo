package pl.shopivo.content;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.HashMap;
import java.util.Map;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;

/** A page from a template is saved as a draft with its [Uzupełnij: …] fields, but published only once they are filled in. */
class PagePlaceholdersIT extends IntegrationTest {

    private static Map<String, Object> page(String body, String status, long version) {
        Map<String, Object> m = new HashMap<>();
        m.put("kind", "PAGE");
        m.put("title", "O nas");
        m.put("slug", "o-nas");
        m.put("body", body);
        m.put("status", status);
        m.put("showInFooter", true);
        m.put("version", version);
        return m;
    }

    @Test
    void pageWithPlaceholdersIsADraftUntilTheyAreFilledIn() {
        ApiClient owner = registeredUser(uniqueEmail("ph"));
        String t = createStore(owner, "Sklep ze wzorem", uniqueSlug("ph"));
        String base = "/api/v1/tenants/" + t + "/content";
        String body = "Wstęp.\n\n## Historia\n\n[Uzupełnij: kiedy powstał sklep]\n\n[uzupełnij: kto za nim stoi] i [Uzupełnij: kiedy powstał sklep]";

        var draft = owner.post(base, page(body, "DRAFT", 0));
        assertThat(draft.status()).as(draft.body()).isEqualTo(201);
        String id = draft.json().get("id").asString();

        var publish = owner.put(base + "/" + id, page(body, "PUBLISHED", draft.json().get("version").asLong()));
        assertThat(publish.code()).isEqualTo("PLACEHOLDERS_LEFT");
        assertThat(publish.json().get("detail").asString()).contains("kiedy powstał sklep · kto za nim stoi");
        assertThat(owner.get(base + "/" + id).json().get("status").asString()).isEqualTo("DRAFT");
        var second = page(body, "PUBLISHED", 0);
        second.put("slug", "o-nas-2");
        assertThat(owner.post(base, second).code()).isEqualTo("PLACEHOLDERS_LEFT");

        var done = owner.put(base + "/" + id, page("Wstęp.\n\n## Historia\n\nOd 2019 roku.", "PUBLISHED", draft.json().get("version").asLong()));
        assertThat(done.status()).as(done.body()).isEqualTo(200);
        assertThat(done.json().get("status").asString()).isEqualTo("PUBLISHED");
    }
}
