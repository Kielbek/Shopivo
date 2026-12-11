package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;
import pl.shopivo.support.ApiClient;
import pl.shopivo.support.IntegrationTest;
import tools.jackson.databind.JsonNode;

/** Product import from CSV: preview without writing, products and variants created, an edited export updates prices and stock. */
class ProductImportIT extends IntegrationTest {

    private static String base(String t) {
        return "/api/v1/tenants/" + t + "/products";
    }

    private static byte[] utf8(String s) {
        return s.getBytes(StandardCharsets.UTF_8);
    }

    @Test
    void importsNewProductsAndUpdatesThemFromAnEditedExport() {
        ApiClient owner = registeredUser(uniqueEmail("imp"));
        String t = createStore(owner, "Sklep Importu", uniqueSlug("imp"));

        var template = owner.get(base(t) + "/import/template.csv");
        assertThat(template.status()).isEqualTo(200);
        assertThat(template.body()).startsWith("﻿id_produktu;nazwa;adres;status");

        String csv = """
                Nazwa;Cena brutto;SKU;Opcje;Stan;Kategorie;VAT proc;Status;Kolor ulubiony
                Kubek ceramiczny;"49,99 zł";KUB-1;;10;Kuchnia;23;aktywny;niebieski
                Koszulka;79,00;KOS-S;Rozmiar=S;5;"Odzież, Koszulki";23;;
                Koszulka;79,00;KOS-M;Rozmiar=M;7;"Odzież, Koszulki";23;;
                Plakat;abc;PLA-1;;;;23;;
                Bez ceny;;BC-1;;;;;;
                """;
        JsonNode preview = owner.upload(base(t) + "/import/preview", utf8(csv), "produkty.csv", "text/csv").json();
        assertThat(preview.get("rows").asInt()).isEqualTo(5);
        assertThat(preview.get("toCreate").asInt()).isEqualTo(2);
        assertThat(preview.get("applied").asBoolean()).isFalse();
        assertThat(preview.get("newCategories").toString()).contains("Kuchnia", "Odzież", "Koszulki");
        assertThat(preview.get("ignoredColumns").toString()).contains("kolor_ulubiony");
        assertThat(preview.get("errors")).hasSize(2);
        assertThat(preview.get("errors").get(0).get("row").asInt()).isEqualTo(5);
        assertThat(preview.get("errors").get(0).get("message").asString()).contains("cena_brutto");
        assertThat(owner.get(base(t)).json().get("totalItems").asInt()).as("preview writes nothing").isZero();

        JsonNode result = owner.upload(base(t) + "/import", utf8(csv), "produkty.csv", "text/csv").json();
        assertThat(result.get("created").asInt()).isEqualTo(2);
        assertThat(result.get("updated").asInt()).isZero();
        JsonNode list = owner.get(base(t) + "?q=koszulka").json().get("items");
        assertThat(list).hasSize(1);
        JsonNode shirt = owner.get(base(t) + "/" + list.get(0).get("id").asString()).json();
        assertThat(shirt.get("status").asString()).isEqualTo("DRAFT");
        assertThat(shirt.get("variants")).hasSize(2);
        assertThat(shirt.get("options").get(0).get("values").toString()).isEqualTo("[\"S\",\"M\"]");
        assertThat(shirt.get("variants").get(1).get("onHand").asInt()).isEqualTo(7);
        assertThat(shirt.get("categories")).hasSize(2);
        JsonNode mug = owner.get(base(t) + "?q=kub-1").json().get("items").get(0);
        assertThat(mug.get("status").asString()).isEqualTo("ACTIVE");
        assertThat(mug.get("minPriceMinor").asLong()).isEqualTo(4999);

        // Export → change a price and a stock level in the spreadsheet → import updates the same products
        String export = owner.get(base(t) + "/export.csv").body();
        assertThat(export).contains("\"Rozmiar=M\"");
        String edited = export.replace("\"KOS-M\";;\"79,00\";\"\";\"7\"", "\"KOS-M\";;\"69,00\";\"79,00\";\"12\"");
        assertThat(edited).isNotEqualTo(export);
        JsonNode second = owner.upload(base(t) + "/import", utf8(edited), "eksport.csv", "text/csv").json();
        assertThat(second.get("errors")).as(second.toString()).isEmpty();
        assertThat(second.get("created").asInt()).isZero();
        assertThat(second.get("updated").asInt()).isEqualTo(2);
        JsonNode after = owner.get(base(t) + "/" + shirt.get("id").asString()).json();
        JsonNode m = after.get("variants").get(1);
        assertThat(m.get("sku").asString()).isEqualTo("KOS-M");
        assertThat(m.get("priceMinor").asLong()).isEqualTo(6900);
        assertThat(m.get("compareAtMinor").asLong()).isEqualTo(7900);
        assertThat(m.get("onHand").asInt()).isEqualTo(12);
        assertThat(after.get("variants")).hasSize(2);

        // A new size added to an existing product by SKU-less row with the product id
        String id = shirt.get("id").asString();
        String addSize = "id_produktu;opcje;sku;cena_brutto;stan\n" + id + ";Rozmiar=L;KOS-L;79,00;3\n";
        JsonNode third = owner.upload(base(t) + "/import", utf8(addSize), "l.csv", "text/csv").json();
        assertThat(third.get("errors")).as(third.toString()).isEmpty();
        assertThat(owner.get(base(t) + "/" + id).json().get("variants")).hasSize(3);

        // Files that are not a product list are refused with a clear message
        var noHeader = owner.upload(base(t) + "/import/preview", utf8("a;b\n1;2\n"), "x.csv", "text/csv");
        assertThat(noHeader.status()).isEqualTo(422);
        assertThat(noHeader.code()).isEqualTo("IMPORT_NO_HEADER");
    }
}
