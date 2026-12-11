package pl.shopivo.domains;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;

import java.util.Map;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.mock.web.MockHttpServletResponse;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Custom domains: added at Cloudflare, served once hostname and certificate are active, primary, plan, removal. */
class CustomDomainsIT extends IntegrationTest {

    @Autowired
    CustomDomains customDomains;
    @Autowired
    StoreDomains storeDomains;

    private MockHttpServletResponse storefront(String host) throws Exception {
        storeDomains.evictCache();
        return mvc.perform(get("/api/v1/storefront/store").header("Host", host)).andReturn().getResponse();
    }

    @Test
    void merchantConnectsOwnDomainWhichGoesLiveAfterCloudflareActivatesIt() throws Exception {
        ApiClient owner = registeredUser(uniqueEmail("dom"));
        String slug = uniqueSlug("dom");
        String t = createStore(owner, "Sklep Domenowy", slug);
        String base = "/api/v1/tenants/" + t + "/domains";
        String host = slug + ".moj-sklep-testowy.pl";
        ApiClient admin = login("admin@shopivo.test", "Platforma!Testowa-2026");
        assertThat(admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/domains.custom", Map.of("value", "true", "reason", "Test domen"))
                .status()).isEqualTo(204);

        JsonNode overview = owner.get(base).json();
        assertThat(overview.get("available").asBoolean()).isTrue();
        assertThat(overview.get("cnameTarget").asString()).isEqualTo("customers.shopivo.test");
        assertThat(overview.get("domains")).hasSize(1);
        assertThat(overview.get("domains").get(0).get("type").asString()).isEqualTo("PLATFORM_SUBDOMAIN");

        // Invalid and platform addresses are refused before anything reaches Cloudflare
        assertThat(owner.post(base, Map.of("hostname", "nie domena")).code()).isEqualTo("INVALID_DOMAIN");
        assertThat(owner.post(base, Map.of("hostname", "inny.shopivo.test")).code()).isEqualTo("DOMAIN_IS_PLATFORM");

        var added = owner.post(base, Map.of("hostname", "https://" + host.toUpperCase() + "/sklep"));
        assertThat(added.status()).as(added.body()).isEqualTo(201);
        JsonNode domain = added.json();
        String id = domain.get("id").asString();
        assertThat(domain.get("hostname").asString()).isEqualTo(host);
        assertThat(domain.get("status").asString()).isEqualTo("PENDING_VERIFICATION");
        assertThat(domain.get("ownershipTxtName").asString()).isEqualTo("_cf-custom-hostname." + host);
        assertThat(domain.get("lastError").asString()).contains("CNAME");
        assertThat(CLOUDFLARE.byHostname(host).path("ssl").path("method").asString()).isEqualTo("http");

        // The same address cannot be added twice (here or by another store)
        assertThat(owner.post(base, Map.of("hostname", host)).code()).isEqualTo("DOMAIN_TAKEN");
        ApiClient other = registeredUser(uniqueEmail("dom2"));
        String t2 = createStore(other, "Inny Sklep", uniqueSlug("dom2"));
        admin.put("/api/v1/admin/subscriptions/" + t2 + "/overrides/domains.custom", Map.of("value", "true", "reason", "Test domen"));
        assertThat(other.post("/api/v1/tenants/" + t2 + "/domains", Map.of("hostname", host)).code()).isEqualTo("DOMAIN_TAKEN");

        // Not live yet: the host does not serve the store and cannot be primary
        assertThat(storefront(host).getStatus()).isEqualTo(404);
        assertThat(owner.post(base + "/" + id + "/primary", Map.of()).code()).isEqualTo("DOMAIN_NOT_ACTIVE");

        // The CNAME is in place: the background check picks up the active hostname and certificate
        CLOUDFLARE.activate(host);
        customDomains.checkDue(500);
        JsonNode live = owner.get(base).json().get("domains").get(1);
        assertThat(live.get("status").asString()).isEqualTo("ACTIVE");
        assertThat(live.get("sslStatus").asString()).isEqualTo("active");
        assertThat(live.get("lastError").isNull()).isTrue();
        var res = storefront(host);
        assertThat(res.getStatus()).isEqualTo(200);
        assertThat(jsonMapper.readTree(res.getContentAsString(java.nio.charset.StandardCharsets.UTF_8)).get("name").asString())
                .isEqualTo("Sklep Domenowy");

        // Primary: the store's address everywhere becomes the custom domain
        assertThat(owner.post(base + "/" + id + "/primary", Map.of()).json().get("primary").asBoolean()).isTrue();
        assertThat(owner.get("/api/v1/tenants/" + t + "/store").json().get("primaryHostname").asString()).isEqualTo(host);

        // Plan without custom domains: the domain stops serving and the store falls back to its subdomain
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/domains.custom", Map.of("value", "false", "reason", "Test domen"));
        assertThat(storefront(host).getStatus()).isEqualTo(404);
        assertThat(owner.get("/api/v1/tenants/" + t + "/store").json().get("primaryHostname").asString()).isEqualTo(slug + ".shopivo.test");
        assertThat(owner.post(base, Map.of("hostname", "drugi-" + host)).status()).isEqualTo(402);
        admin.put("/api/v1/admin/subscriptions/" + t + "/overrides/domains.custom", Map.of("value", "true", "reason", "Test domen"));

        // Cloudflare blocks the hostname: it stops serving and hands the primary role back
        CLOUDFLARE.block(host);
        assertThat(owner.post(base + "/" + id + "/check", Map.of()).json().get("status").asString()).as("checked moments ago").isEqualTo("ACTIVE");
        customDomains.manualCheckGap = java.time.Duration.ZERO;
        assertThat(owner.post(base + "/" + id + "/check", Map.of()).json().get("status").asString()).isEqualTo("FAILED");
        JsonNode after = owner.get(base).json().get("domains");
        assertThat(after.get(1).get("status").asString()).isEqualTo("FAILED");
        assertThat(after.get(1).get("primary").asBoolean()).isFalse();
        assertThat(after.get(0).get("primary").asBoolean()).isTrue();
        assertThat(storefront(host).getStatus()).isEqualTo(404);

        // Someone from another store cannot touch the domain; removal clears Cloudflare too
        assertThat(other.delete(base + "/" + id).status()).as("another store's owner").isIn(403, 404);
        assertThat(owner.delete(base + "/" + id).status()).isEqualTo(204);
        assertThat(CLOUDFLARE.byHostname(host)).isNull();
        assertThat(owner.get(base).json().get("domains")).hasSize(1);
        assertThat(owner.delete(base + "/" + after.get(0).get("id").asString()).status()).as("platform subdomain").isEqualTo(404);
    }
}
