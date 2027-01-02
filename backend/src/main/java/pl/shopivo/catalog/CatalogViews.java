package pl.shopivo.catalog;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/** Read models of the catalogue (API). Amounts in minor units (grosze), prices as entered by the merchant (gross). */
public final class CatalogViews {

    private CatalogViews() {
    }

    public record CategoryView(UUID id, UUID parentId, String name, String slug, String description, int position, int depth,
            boolean visible, String seoTitle, String seoDescription, long productCount, long version, java.util.Map<String, String> image) {
    }

    public record CategoryRef(UUID id, String name) {
    }

    public record BrandView(UUID id, String name, String slug, long productCount) {
    }

    /**
     * A product option. {@code type} says how the shop shows it: {@code text} as buttons with the value (sizes,
     * capacities…), {@code color} as colour swatches; {@code colors} maps a value to {@code #rrggbb}.
     * Options saved before types existed get {@code color} when named like a colour.
     */
    public record OptionView(String name, List<String> values, String type, Map<String, String> colors, Map<String, UUID> imageIds,
            Map<String, String> measurements) {
        public OptionView(String name, List<String> values, String type, Map<String, String> colors) {
            this(name, values, type, colors, Map.of(), Map.of());
        }

        public OptionView {
            type = OptionTypes.type(type, name);
            colors = colors == null ? Map.of() : colors;
            imageIds = imageIds == null ? Map.of() : imageIds;
            measurements = measurements == null ? Map.of() : measurements;
        }

        public OptionView(String name, List<String> values) {
            this(name, values, null, null);
        }
    }

    public record VariantView(UUID id, Map<String, String> optionValues, String title, String sku, String ean, long priceMinor,
            Long compareAtMinor, Long costMinor, String currency, Long lowestPrice30dMinor, Integer weightGrams,
            Integer lengthMm, Integer widthMm, Integer heightMm, boolean trackInventory, boolean allowBackorder,
            Integer onHand, Integer reserved, Integer available) {
    }

    public record ProductView(UUID id, String name, String slug, String description, ProductStatus status, ProductType type,
            BrandView brand, int vatRateBps, List<CategoryRef> categories, String seoTitle, String seoDescription,
            List<OptionView> options, List<VariantView> variants, List<pl.shopivo.media.Media.ImageView> images,
            Instant publishedAt, Instant createdAt, Instant updatedAt, long version, Release release) {
    }

    /** Drop of a product: on sale from {@code at}; before it shown with a countdown ({@code preview}) or hidden. */
    public record Release(Instant at, boolean preview) {
    }

    public record ProductRow(UUID id, String name, String slug, ProductStatus status, ProductType type, int variantCount,
            String sku, long minPriceMinor, long maxPriceMinor, String currency, Integer stock, boolean lowStock,
            List<String> categories, String thumbnailUrl, Instant updatedAt,
            /** Upcoming release (drop), null when on sale already or without one. */
            Instant releaseAt) {
    }

    public record InventoryRow(UUID variantId, UUID productId, String productName, String variantTitle, String sku,
            ProductStatus productStatus, int onHand, int reserved, int available, int lowStockThreshold, boolean low,
            Instant updatedAt, String thumbnailUrl) {
    }

    public record MovementView(UUID id, int delta, int onHandAfter, MovementReason reason, String note, String reference,
            String actorName, Instant createdAt) {
    }

    public record CatalogStats(long products, long activeProducts, long draftProducts, long lowStockVariants,
            long outOfStockVariants) {
    }
}
