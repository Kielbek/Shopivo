package pl.shopivo.themes;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

class ThemeRegistryTest {

    @Test
    void onlyTemplatePackagesAreOfferedAndRetiredCodesMapToOne() {
        assertThat(ThemeRegistry.PRESETS).extracting(ThemeRegistry.Preset::code).containsExactly("BAWILOO", "VELMIRA", "LULLORA", "NORDIVO", "DISTRICTSTUDIO", "LUNEA", "MAISON", "VERRA", "RYTM", "BABEL", "FALA", "VOLTO", "AUTOMOTO");
        assertThat(ThemeRegistry.preset(ThemeRegistry.DEFAULT_CODE)).isPresent();
        assertThat(ThemeRegistry.current("HOME")).isEqualTo("NORDIVO");
        assertThat(ThemeRegistry.current("BEAUTY")).isEqualTo("VELMIRA");
        assertThat(ThemeRegistry.current("TOYS")).isEqualTo("BAWILOO");
        // Véra and the other retired templates without a close successor: the default template
        assertThat(ThemeRegistry.current("VERA")).isEqualTo(ThemeRegistry.DEFAULT_CODE);
        assertThat(ThemeRegistry.current("JEWELRY")).isEqualTo(ThemeRegistry.DEFAULT_CODE);
        assertThat(ThemeRegistry.current(null)).isEqualTo(ThemeRegistry.DEFAULT_CODE);
        assertThat(ThemeRegistry.current("LULLORA")).isEqualTo("LULLORA");
        for (String successor : ThemeRegistry.RETIRED.values()) assertThat(ThemeRegistry.preset(successor)).as(successor).isPresent();
    }

    @Test
    void luneaGalleryResolvesAllPhotosInDisplayOrder() {
        var samples = ThemeSamples.productsFor("LUNEA");
        assertThat(samples).hasSize(8);
        var gallery = samples.getFirst().gallery();
        assertThat(gallery).hasSize(5).doesNotHaveDuplicates();
        assertThat(gallery.getFirst()).isEqualTo(samples.getFirst().image());
        for (String photo : gallery) assertThat(ThemeAssets.find(photo)).isPresent();
        assertThat(samples.getLast().gallery()).containsExactly(samples.getLast().image());
    }
}
