package pl.shopivo.catalog;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.text.Normalizer;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.UUID;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import pl.shopivo.audit.AuditEntry;
import pl.shopivo.audit.AuditLog;
import pl.shopivo.catalog.CatalogViews.ProductView;
import pl.shopivo.catalog.CatalogViews.VariantView;
import pl.shopivo.shared.error.ApiException;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shared.security.SecurityUtils;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Product import from CSV — the same columns as {@link Products#exportCsv()}, so an export edited in a spreadsheet can be
 * imported back. Rows with the same {@code id_produktu} (or, without it, the same name) form one product; each row is a
 * variant, its options in {@code opcje} ("Kolor=Biały | Rozmiar=M"). A row whose product id or SKU already exists
 * updates that product (prices, stock, fields given); other products are created, as drafts unless a status is given.
 * Missing categories are created. {@link #preview} validates and describes what would happen without writing anything;
 * {@link #apply} imports product by product (each in its own transaction) and reports errors per row.
 */
@Service
public class ProductImport {

    public static final int MAX_ROWS = 5000;
    public static final int MAX_BYTES = 5 * 1024 * 1024;
    static final List<String> COLUMNS = List.of("id_produktu", "nazwa", "adres", "status", "typ", "vat_proc", "kategorie", "opcje", "sku",
            "ean", "cena_brutto", "cena_przed_obnizka", "stan", "waga_g", "opis");

    public record RowError(int row, String message) {
    }

    public record PlannedProduct(String name, String action, int variants, List<Integer> rows) {
    }

    public record Report(int rows, int toCreate, int toUpdate, List<String> newCategories, List<PlannedProduct> products,
            List<RowError> errors, List<String> ignoredColumns, boolean applied, int created, int updated) {
    }

    private final org.springframework.transaction.support.TransactionTemplate tx;
    private final Products products;
    private final Categories categories;
    private final Inventory inventory;
    private final JdbcTemplate jdbc;
    private final AuditLog auditLog;

    ProductImport(Products products, Categories categories, Inventory inventory, JdbcTemplate jdbc, AuditLog auditLog,
            org.springframework.transaction.support.TransactionTemplate tx) {
        this.tx = tx;
        this.products = products;
        this.categories = categories;
        this.inventory = inventory;
        this.jdbc = jdbc;
        this.auditLog = auditLog;
    }

    // ------------------------------------------------------------------------------------------------ model

    /** One parsed data row (1-based row number as the spreadsheet shows it, header = row 1). */
    record Row(int number, Map<String, String> cells, Map<String, String> options, Long price, Long compareAt, Integer stock,
            Integer weight, Integer vat, ProductStatus status, ProductType type, List<String> categories) {
        String get(String column) {
            String v = cells.get(column);
            return v == null || v.isBlank() ? null : v.strip();
        }
    }

    /** Rows of one product, the existing product when it is an update. */
    record Group(String key, List<Row> rows, UUID existingId) {
        Row first() {
            return rows.getFirst();
        }
    }

    private record Parsed(List<Group> groups, List<RowError> errors, List<String> ignored, int rows, Set<String> newCategories) {
    }

    // ------------------------------------------------------------------------------------------------ API

    public Report preview(byte[] file) {
        TenantContext.requireTenantId();
        Parsed p = parse(file);
        return report(p, false, 0, 0, p.errors());
    }

    public Report apply(byte[] file) {
        UUID tenant = TenantContext.requireTenantId();
        Parsed p = parse(file);
        List<RowError> errors = new ArrayList<>(p.errors());
        Map<String, UUID> categoryIds = categoryIds();
        int created = 0;
        int updated = 0;
        for (Group g : p.groups()) {
            try {
                Map<String, UUID> pending = new HashMap<>();
                tx.executeWithoutResult(status -> {
                    List<UUID> cats = resolveCategories(g, categoryIds, pending);
                    if (g.existingId() == null) products.create(createInput(g, cats));
                    else update(g, cats);
                });
                categoryIds.putAll(pending);
                if (g.existingId() == null) created++;
                else updated++;
            } catch (ApiException e) {
                errors.add(new RowError(g.first().number(), label(g) + ": " + e.getMessage()));
            } catch (org.springframework.dao.DataAccessException e) {
                errors.add(new RowError(g.first().number(), label(g) + ": nie udało się zapisać produktu (np. adres lub SKU zajęty)."));
            }
        }
        auditLog.record(AuditEntry.tenant("catalog.products.imported", tenant, "product", null)
                .with(Map.of("created", created, "updated", updated, "errors", errors.size())));
        errors.sort(java.util.Comparator.comparingInt(RowError::row));
        return report(p, true, created, updated, errors);
    }

    private static String label(Group g) {
        return g.first().get("nazwa") != null ? g.first().get("nazwa") : "Produkt";
    }

    private Report report(Parsed p, boolean applied, int created, int updated, List<RowError> errors) {
        List<PlannedProduct> planned = p.groups().stream().limit(200).map(g -> new PlannedProduct(
                g.first().get("nazwa") != null ? g.first().get("nazwa") : g.key(), g.existingId() == null ? "CREATE" : "UPDATE",
                g.rows().size(), g.rows().stream().map(Row::number).toList())).toList();
        int toCreate = (int) p.groups().stream().filter(g -> g.existingId() == null).count();
        return new Report(p.rows(), toCreate, p.groups().size() - toCreate, List.copyOf(p.newCategories()), planned,
                List.copyOf(errors), p.ignored(), applied, created, updated);
    }

    // ------------------------------------------------------------------------------------------------ parsing

    private Parsed parse(byte[] file) {
        if (file == null || file.length == 0) throw new BusinessRuleException("IMPORT_EMPTY", "Plik jest pusty.");
        if (file.length > MAX_BYTES) throw new BusinessRuleException("IMPORT_TOO_LARGE", "Plik może mieć najwyżej 5 MB.");
        String text = new String(file, StandardCharsets.UTF_8);
        if (text.indexOf('�') >= 0) {
            // Not UTF-8: older Polish Excel saves "CSV" as Windows-1250
            text = new String(file, java.nio.charset.Charset.forName("windows-1250"));
        }
        if (text.startsWith("﻿")) text = text.substring(1);
        List<List<String>> lines = Csv.parse(text);
        if (lines.isEmpty()) throw new BusinessRuleException("IMPORT_EMPTY", "Plik jest pusty.");
        List<String> header = lines.getFirst().stream().map(ProductImport::column).toList();
        if (!header.contains("nazwa") && !header.contains("id_produktu") && !header.contains("sku")) {
            throw new BusinessRuleException("IMPORT_NO_HEADER",
                    "Pierwszy wiersz musi zawierać nazwy kolumn, m.in. „nazwa” i „cena_brutto”. Pobierz szablon albo eksport produktów.");
        }
        if (!header.contains("cena_brutto")) {
            throw new BusinessRuleException("IMPORT_NO_PRICE", "Brakuje kolumny „cena_brutto”.");
        }
        List<String> ignored = header.stream().filter(h -> !h.isEmpty() && !COLUMNS.contains(h) && !h.equals("wariant")).distinct().toList();
        if (lines.size() - 1 > MAX_ROWS) {
            throw new BusinessRuleException("IMPORT_TOO_MANY_ROWS", "Plik może mieć najwyżej " + MAX_ROWS + " wierszy z produktami.");
        }

        List<RowError> errors = new ArrayList<>();
        List<Row> rows = new ArrayList<>();
        // Products with a broken row are skipped whole, so a product is never imported with a variant missing
        Set<String> badKeys = new java.util.HashSet<>();
        int dataRows = 0;
        for (int i = 1; i < lines.size(); i++) {
            List<String> line = lines.get(i);
            if (line.stream().allMatch(String::isBlank)) continue;
            dataRows++;
            Map<String, String> cells = new HashMap<>();
            for (int c = 0; c < header.size() && c < line.size(); c++) {
                if (!header.get(c).isEmpty()) cells.putIfAbsent(header.get(c), unguard(line.get(c)));
            }
            Row row = row(i + 1, cells, errors);
            if (row != null) {
                rows.add(row);
            } else {
                badKeys.add(rawKey(cells));
            }
        }

        // Existing products: by id and by SKU
        Map<String, UUID> skuOwners = new HashMap<>();
        UUID tenant = TenantContext.requireTenantId();
        jdbc.query("select lower(sku), product_id from product_variants where tenant_id = ? and sku is not null",
                rs -> { skuOwners.put(rs.getString(1), rs.getObject(2, UUID.class)); }, tenant);
        Set<UUID> productIds = new java.util.HashSet<>(jdbc.queryForList("select id from products where tenant_id = ?", UUID.class, tenant));

        Map<String, Group> groups = new LinkedHashMap<>();
        Set<String> skusInFile = new java.util.HashSet<>();
        for (Row r : rows) {
            String sku = r.get("sku");
            if (badKeys.contains(rawKey(r.cells()))) {
                errors.add(new RowError(r.number(), "Pominięty — inny wiersz tego produktu ma błąd."));
                continue;
            }
            if (sku != null && !skusInFile.add(sku.toLowerCase(Locale.ROOT))) {
                errors.add(new RowError(r.number(), "SKU „" + sku + "” występuje w pliku więcej niż raz."));
                continue;
            }
            UUID existing = null;
            String id = r.get("id_produktu");
            if (id != null) {
                try {
                    existing = UUID.fromString(id);
                } catch (IllegalArgumentException e) {
                    errors.add(new RowError(r.number(), "Nieprawidłowe id_produktu."));
                    continue;
                }
                if (!productIds.contains(existing)) {
                    errors.add(new RowError(r.number(), "Nie ma produktu o tym id_produktu w tym sklepie — usuń id, aby utworzyć nowy produkt."));
                    continue;
                }
            } else if (sku != null && skuOwners.containsKey(sku.toLowerCase(Locale.ROOT))) {
                existing = skuOwners.get(sku.toLowerCase(Locale.ROOT));
            }
            if (existing == null && r.get("nazwa") == null) {
                errors.add(new RowError(r.number(), "Podaj nazwę produktu."));
                continue;
            }
            if (existing == null && r.price() == null) {
                errors.add(new RowError(r.number(), "Podaj cenę brutto."));
                continue;
            }
            String key = existing != null ? existing.toString() : "name:" + r.get("nazwa").toLowerCase(Locale.ROOT);
            UUID owner = existing;
            groups.computeIfAbsent(key, k -> new Group(k, new ArrayList<>(), owner)).rows().add(r);
        }

        // Product-level checks: variants need options, at most 100 variants and 3 options
        List<Group> valid = new ArrayList<>();
        for (Group g : groups.values()) {
            String problem = null;
            if (g.rows().size() > 100) problem = "Produkt może mieć najwyżej 100 wariantów.";
            else if (g.existingId() == null && g.rows().size() > 1 && g.rows().stream().anyMatch(r -> r.options().isEmpty())) {
                problem = "Kilka wierszy tego samego produktu to warianty — każdy musi mieć opcje w kolumnie „opcje”, np. Rozmiar=M.";
            } else if (g.rows().stream().map(r -> r.options().keySet()).distinct().count() > 1) {
                problem = "Warianty jednego produktu muszą mieć te same nazwy opcji.";
            } else if (g.first().options().size() > 3) {
                problem = "Produkt może mieć najwyżej 3 opcje.";
            } else if (g.rows().stream().map(Row::options).filter(o -> !o.isEmpty()).distinct().count()
                    < g.rows().stream().filter(r -> !r.options().isEmpty()).count()) {
                problem = "Dwa warianty mają te same opcje.";
            }
            if (problem != null) {
                errors.add(new RowError(g.first().number(), problem));
            } else {
                valid.add(g);
            }
        }

        Map<String, UUID> known = categoryIds();
        Set<String> newCategories = new LinkedHashSet<>();
        for (Group g : valid) {
            for (String c : g.first().categories()) {
                if (!known.containsKey(c.toLowerCase(Locale.ROOT))) newCategories.add(c);
            }
        }
        errors.sort(java.util.Comparator.comparingInt(RowError::row));
        return new Parsed(valid, errors, ignored, dataRows, newCategories);
    }

    private static String rawKey(Map<String, String> cells) {
        String id = cells.get("id_produktu");
        if (id != null && !id.isBlank()) return "id:" + id.strip().toLowerCase(Locale.ROOT);
        String name = cells.get("nazwa");
        return "name:" + (name == null ? "" : name.strip().toLowerCase(Locale.ROOT));
    }

    private Row row(int number, Map<String, String> cells, List<RowError> errors) {
        try {
            Map<String, String> options = options(cells.get("opcje"));
            Long price = money(cells.get("cena_brutto"), "cena_brutto");
            if (price != null && price <= 0) throw new BusinessRuleException("X", "Cena brutto musi być większa od zera.");
            Long compare = money(cells.get("cena_przed_obnizka"), "cena_przed_obnizka");
            Integer stock = integer(cells.get("stan"), "stan", 0, 1_000_000);
            Integer weight = integer(cells.get("waga_g"), "waga_g", 0, 1_000_000);
            Integer vat = vat(cells.get("vat_proc"));
            ProductStatus status = status(cells.get("status"));
            ProductType type = type(cells.get("typ"));
            String name = cells.get("nazwa");
            if (name != null && name.strip().length() > 200) throw new BusinessRuleException("X", "Nazwa może mieć najwyżej 200 znaków.");
            String sku = cells.get("sku");
            if (sku != null && sku.strip().length() > 64) throw new BusinessRuleException("X", "SKU może mieć najwyżej 64 znaki.");
            List<String> cats = new ArrayList<>();
            String rawCats = cells.get("kategorie");
            if (rawCats != null) {
                for (String c : rawCats.split("[,|]")) {
                    String t = c.strip();
                    if (!t.isEmpty() && t.length() <= 100 && cats.stream().noneMatch(t::equalsIgnoreCase)) cats.add(t);
                }
            }
            if (cats.size() > 20) throw new BusinessRuleException("X", "Produkt może mieć najwyżej 20 kategorii.");
            return new Row(number, cells, options, price, compare, stock, weight, vat, status, type, cats);
        } catch (BusinessRuleException e) {
            errors.add(new RowError(number, e.getMessage()));
            return null;
        }
    }

    /** "Kolor=Biały | Rozmiar=M" (also "Kolor: Biały; Rozmiar: M"). */
    static Map<String, String> options(String raw) {
        Map<String, String> result = new LinkedHashMap<>();
        if (raw == null || raw.isBlank()) return result;
        for (String part : raw.split("[|;]")) {
            if (part.isBlank()) continue;
            int eq = part.indexOf('=') >= 0 ? part.indexOf('=') : part.indexOf(':');
            if (eq <= 0 || eq == part.length() - 1) {
                throw new BusinessRuleException("X", "Opcje zapisz jako Nazwa=Wartość, np. Kolor=Biały | Rozmiar=M.");
            }
            String name = part.substring(0, eq).strip();
            String value = part.substring(eq + 1).strip();
            if (name.length() > 40 || value.length() > 60) throw new BusinessRuleException("X", "Za długa nazwa lub wartość opcji.");
            if (result.keySet().stream().anyMatch(name::equalsIgnoreCase)) throw new BusinessRuleException("X", "Opcja „" + name + "” powtarza się.");
            result.put(name, value);
        }
        return result;
    }

    /** "1 299,00 zł", "49.99", "49" → minor units. */
    static Long money(String raw, String column) {
        if (raw == null || raw.isBlank()) return null;
        String v = raw.replace(' ', ' ').replaceAll("(?i)\\s*(zł|pln)\\s*$", "").replace(" ", "").strip();
        if (v.matches("\\d{1,3}(\\.\\d{3})+,\\d{1,2}")) v = v.replace(".", "");
        v = v.replace(',', '.');
        try {
            BigDecimal d = new BigDecimal(v);
            if (d.scale() > 2 || d.signum() < 0 || d.compareTo(BigDecimal.valueOf(10_000_000)) > 0) throw new NumberFormatException();
            return d.movePointRight(2).longValueExact();
        } catch (NumberFormatException | ArithmeticException e) {
            throw new BusinessRuleException("X", "Nieprawidłowa kwota w kolumnie „" + column + "”: " + raw.strip() + ".");
        }
    }

    private static Integer integer(String raw, String column, int min, int max) {
        if (raw == null || raw.isBlank()) return null;
        try {
            BigDecimal d = new BigDecimal(raw.strip().replace(" ", "").replace(',', '.'));
            int v = d.intValueExact();
            if (v < min || v > max) throw new NumberFormatException();
            return v;
        } catch (NumberFormatException | ArithmeticException e) {
            throw new BusinessRuleException("X", "Nieprawidłowa liczba w kolumnie „" + column + "”: " + raw.strip() + ".");
        }
    }

    private static Integer vat(String raw) {
        if (raw == null || raw.isBlank()) return null;
        String v = raw.strip().replace("%", "").replace(',', '.').strip();
        if (v.equalsIgnoreCase("zw")) return 0;
        try {
            int bps = new BigDecimal(v).movePointRight(2).intValueExact();
            if (!Set.of(2300, 800, 500, 0).contains(bps)) throw new NumberFormatException();
            return bps;
        } catch (NumberFormatException | ArithmeticException e) {
            throw new BusinessRuleException("X", "Stawka VAT musi wynosić 23, 8, 5 albo 0.");
        }
    }

    private static ProductStatus status(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return switch (fold(raw)) {
            case "active", "aktywny", "aktywne", "opublikowany" -> ProductStatus.ACTIVE;
            case "draft", "szkic", "wersja robocza" -> ProductStatus.DRAFT;
            case "archived", "archiwalny", "zarchiwizowany", "archiwum" -> ProductStatus.ARCHIVED;
            default -> throw new BusinessRuleException("X", "Status: ACTIVE (aktywny), DRAFT (szkic) albo ARCHIVED (archiwalny).");
        };
    }

    private static ProductType type(String raw) {
        if (raw == null || raw.isBlank()) return null;
        return switch (fold(raw)) {
            case "physical", "fizyczny" -> ProductType.PHYSICAL;
            case "digital", "cyfrowy" -> ProductType.DIGITAL;
            default -> throw new BusinessRuleException("X", "Typ: PHYSICAL (fizyczny) albo DIGITAL (cyfrowy).");
        };
    }

    /** Header name → column key: lower case, no diacritics, spaces as underscores ("Cena brutto" → "cena_brutto"). */
    static String column(String raw) {
        return fold(raw).replaceAll("[\\s-]+", "_");
    }

    private static String fold(String raw) {
        String s = Normalizer.normalize(raw.strip().toLowerCase(Locale.ROOT), Normalizer.Form.NFD).replaceAll("\\p{M}", "");
        return s.replace('ł', 'l');
    }

    /** Undoes the export's formula guard ("'=..." → "=..."). */
    private static String unguard(String v) {
        return v.length() > 1 && v.charAt(0) == '\'' && "=+-@".indexOf(v.charAt(1)) >= 0 ? v.substring(1) : v;
    }

    // ------------------------------------------------------------------------------------------------ writing

    private Map<String, UUID> categoryIds() {
        Map<String, UUID> ids = new HashMap<>();
        categories.list().forEach(c -> ids.putIfAbsent(c.name().toLowerCase(Locale.ROOT), c.id()));
        return ids;
    }

    private List<UUID> resolveCategories(Group g, Map<String, UUID> known, Map<String, UUID> pending) {
        List<UUID> ids = new ArrayList<>();
        for (String name : g.first().categories()) {
            String key = name.toLowerCase(Locale.ROOT);
            UUID id = known.getOrDefault(key, pending.get(key));
            if (id == null) {
                id = categories.create(new Categories.CategoryInput(name, null, null, null, null, true, null, null, 0)).id();
                pending.put(key, id);
            }
            ids.add(id);
        }
        return ids;
    }

    private Products.ProductInput createInput(Group g, List<UUID> categoryIds) {
        Row f = g.first();
        List<Products.OptionInput> options = new ArrayList<>();
        for (String name : f.options().keySet()) {
            options.add(new Products.OptionInput(name, g.rows().stream().map(r -> r.options().get(name)).distinct().toList()));
        }
        List<Products.VariantInput> variants = g.rows().stream().map(r -> new Products.VariantInput(null, r.options(), r.get("sku"), r.get("ean"),
                r.price(), r.compareAt(), null, r.weight(), null, null, null, r.stock() != null, false, r.stock())).toList();
        return new Products.ProductInput(f.get("nazwa"), f.get("adres"), f.get("opis"), f.status(), f.type(), null, f.vat(), categoryIds,
                null, null, options, variants, 0);
    }

    private void update(Group g, List<UUID> categoryIds) {
        ProductView p = products.get(g.existingId());
        Row f = g.first();
        Map<String, List<String>> optionValues = new LinkedHashMap<>();
        p.options().forEach(o -> optionValues.put(o.name(), new ArrayList<>(o.values())));
        List<Products.VariantInput> variants = new ArrayList<>();
        Map<UUID, Integer> stockToSet = new HashMap<>();
        Set<UUID> matched = new java.util.HashSet<>();
        for (VariantView v : p.variants()) {
            Row r = g.rows().stream().filter(x -> matches(x, v, p.variants().size())).findFirst().orElse(null);
            if (r != null) {
                matched.add(v.id());
                if (r.stock() != null && v.trackInventory()) stockToSet.put(v.id(), r.stock());
            }
            variants.add(new Products.VariantInput(v.id(), v.optionValues(), r != null && r.get("sku") != null ? r.get("sku") : v.sku(),
                    r != null && r.get("ean") != null ? r.get("ean") : v.ean(), r != null && r.price() != null ? r.price() : v.priceMinor(),
                    r != null && r.get("cena_przed_obnizka") != null ? r.compareAt() : v.compareAtMinor(), v.costMinor(),
                    r != null && r.weight() != null ? r.weight() : v.weightGrams(), v.lengthMm(), v.widthMm(), v.heightMm(), v.trackInventory(),
                    v.allowBackorder(), null));
        }
        // Rows that are not existing variants become new variants (they need options matching the product's)
        for (Row r : g.rows()) {
            boolean isExisting = p.variants().stream().anyMatch(v -> matched.contains(v.id()) && matches(r, v, p.variants().size()));
            if (isExisting) continue;
            if (r.price() == null) throw new BusinessRuleException("X", "Nowy wariant (wiersz " + r.number() + ") potrzebuje ceny brutto.");
            if (!r.options().keySet().equals(optionValues.keySet())) {
                throw new BusinessRuleException("X", "Wiersz " + r.number() + ": nowy wariant musi mieć opcje " + String.join(", ", optionValues.keySet()) + ".");
            }
            r.options().forEach((k, val) -> {
                if (optionValues.get(k).stream().noneMatch(val::equalsIgnoreCase)) optionValues.get(k).add(val);
            });
            variants.add(new Products.VariantInput(null, r.options(), r.get("sku"), r.get("ean"), r.price(), r.compareAt(), null, r.weight(),
                    null, null, null, r.stock() != null, false, r.stock()));
        }
        // keep how each existing option is shown (buttons / colour swatches) and its colours
        Map<String, CatalogViews.OptionView> previous = new java.util.HashMap<>();
        p.options().forEach(o -> previous.put(o.name(), o));
        List<Products.OptionInput> options = optionValues.entrySet().stream().map(e -> {
            CatalogViews.OptionView was = previous.get(e.getKey());
            return was == null ? new Products.OptionInput(e.getKey(), e.getValue())
                    : new Products.OptionInput(e.getKey(), e.getValue(), was.type(), was.colors(), was.imageIds(), was.measurements());
        }).toList();
        String release = p.release() == null || p.release().at() == null ? null
                : LocalDateTime.ofInstant(p.release().at(), Products.WARSAW).toString();
        Products.ReleaseInput releaseInput = release == null ? null : new Products.ReleaseInput(release, p.release().preview());
        List<UUID> cats = f.get("kategorie") != null ? categoryIds : p.categories().stream().map(CatalogViews.CategoryRef::id).toList();
        products.update(p.id(), new Products.ProductInput(
                f.get("nazwa") != null ? f.get("nazwa") : p.name(), f.get("adres") != null ? f.get("adres") : p.slug(),
                f.get("opis") != null ? f.get("opis") : p.description(), f.status() != null ? f.status() : p.status(),
                f.type() != null ? f.type() : p.type(), p.brand() == null ? null : p.brand().id(), f.vat() != null ? f.vat() : p.vatRateBps(),
                cats, p.seoTitle(), p.seoDescription(), options, variants, p.version(), releaseInput));
        UUID actor = SecurityUtils.currentUser().map(u -> u.id()).orElse(null);
        stockToSet.forEach((variantId, stock) -> inventory.adjust(variantId, Inventory.Mode.SET, stock, MovementReason.CORRECTION,
                "Import CSV", actor));
    }

    /** A row is an existing variant when its SKU matches, or by options (a single-variant product: any row). */
    private static boolean matches(Row r, VariantView v, int variantCount) {
        String sku = r.get("sku");
        if (sku != null && v.sku() != null) return sku.equalsIgnoreCase(v.sku());
        if (!r.options().isEmpty()) {
            return r.options().size() == v.optionValues().size() && r.options().entrySet().stream()
                    .allMatch(e -> e.getValue().equalsIgnoreCase(v.optionValues().getOrDefault(e.getKey(), "")));
        }
        return variantCount == 1;
    }

    // ------------------------------------------------------------------------------------------------ CSV

    /** RFC 4180 with the delimiter guessed from the header line (semicolon — Polish Excel, comma or tab). */
    static final class Csv {
        static List<List<String>> parse(String text) {
            int firstBreak = text.indexOf('\n');
            String head = firstBreak < 0 ? text : text.substring(0, firstBreak);
            char delimiter = count(head, ';') >= count(head, ',') ? (count(head, '\t') > count(head, ';') ? '\t' : ';')
                    : (count(head, '\t') > count(head, ',') ? '\t' : ',');
            List<List<String>> rows = new ArrayList<>();
            List<String> row = new ArrayList<>();
            StringBuilder cell = new StringBuilder();
            boolean quoted = false;
            for (int i = 0; i < text.length(); i++) {
                char c = text.charAt(i);
                if (quoted) {
                    if (c == '"') {
                        if (i + 1 < text.length() && text.charAt(i + 1) == '"') {
                            cell.append('"');
                            i++;
                        } else {
                            quoted = false;
                        }
                    } else {
                        cell.append(c);
                    }
                } else if (c == '"' && cell.isEmpty()) {
                    quoted = true;
                } else if (c == delimiter) {
                    row.add(cell.toString());
                    cell.setLength(0);
                } else if (c == '\n' || c == '\r') {
                    if (c == '\r' && i + 1 < text.length() && text.charAt(i + 1) == '\n') i++;
                    row.add(cell.toString());
                    cell.setLength(0);
                    rows.add(row);
                    row = new ArrayList<>();
                } else {
                    cell.append(c);
                }
            }
            if (!cell.isEmpty() || !row.isEmpty()) {
                row.add(cell.toString());
                rows.add(row);
            }
            return rows;
        }

        private static int count(String s, char c) {
            int n = 0;
            boolean q = false;
            for (char x : s.toCharArray()) {
                if (x == '"') q = !q;
                else if (x == c && !q) n++;
            }
            return n;
        }
    }

    /** Template with the columns and two example products (the second with variants). */
    public static String template() {
        return "﻿" + String.join(";", COLUMNS) + "\n"
                + ";Kubek ceramiczny;;DRAFT;PHYSICAL;23;Kuchnia;;KUB-1;;49,99;;10;350;Kubek 300 ml\n"
                + ";Koszulka bawełniana;;DRAFT;PHYSICAL;23;Odzież, Koszulki;Rozmiar=S | Kolor=Biały;KOS-S-B;;79,00;99,00;5;180;\n"
                + ";Koszulka bawełniana;;DRAFT;PHYSICAL;23;Odzież, Koszulki;Rozmiar=M | Kolor=Biały;KOS-M-B;;79,00;99,00;8;190;\n";
    }
}
