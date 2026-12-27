package pl.shopivo.themes;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;
import tools.jackson.databind.json.JsonMapper;

class TemplatePackagesTest {

    private final TemplatePackages packages = new TemplatePackages(JsonMapper.builder().build());

    @Test
    void aHeaderWithOwnLinkBlocksGetsTheStoreMenuSettingWhileTemplatesThatHaveItKeepTheirs() {
        var district = packages.get("DISTRICTSTUDIO").orElseThrow().sections().get("header");
        assertThat(district.settings().getFirst().id()).isEqualTo("menu_source");
        assertThat(district.settings().getFirst().defaultValue().asString()).isEqualTo("links");
        var velmira = packages.get("VELMIRA").orElseThrow().sections().get("header");
        assertThat(velmira.settings().stream().filter(s -> s.id().equals("menu_source")).count()).isEqualTo(1);
    }

    @Test
    void everyHeaderGetsTheCartDrawerSettingOnByDefault() {
        for (String code : java.util.List.of("VELMIRA", "BAWILOO", "LULLORA", "NORDIVO", "DISTRICTSTUDIO", "AUTOMOTO")) {
            var header = packages.get(code).orElseThrow().sections().get("header");
            var drawer = header.settings().stream().filter(s -> s.id().equals("cart_drawer")).toList();
            assertThat(drawer).as(code).hasSize(1);
            assertThat(drawer.getFirst().defaultValue().asString()).isEqualTo("drawer");
        }
    }

    @Test
    void theCartPanelIsALayoutPartAndNotASectionTheMerchantCanPlace() {
        for (String code : java.util.List.of("VELMIRA", "BAWILOO", "LULLORA", "NORDIVO", "DISTRICTSTUDIO", "AUTOMOTO")) {
            assertThat(packages.get(code).orElseThrow().sections()).as(code).doesNotContainKey("cart-drawer");
        }
    }
    @Test
    void allPackagesUseTheSamePlatformPageSchemas() {
        var canonical = packages.get("VELMIRA").orElseThrow();
        for (String code : java.util.List.of("VELMIRA", "BAWILOO", "LULLORA", "NORDIVO", "DISTRICTSTUDIO", "AUTOMOTO")) {
            var pkg = packages.get(code).orElseThrow();
            for (String type : TemplatePackages.PLATFORM_SECTIONS) {
                assertThat(pkg.sections().get(type)).as(code + " / " + type).isNotNull().isSameAs(canonical.sections().get(type));
            }
            var page = pkg.defaults().get("checkout");
            String first = page.get("order").get(0).asString();
            assertThat(page.get("sections").get(first).get("type").asString()).isEqualTo("main-checkout");
        }
    }
}
