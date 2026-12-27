package pl.shopivo.shipping.web;

import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.List;
import java.util.UUID;
import org.apache.pdfbox.Loader;
import org.apache.pdfbox.multipdf.PDFMergerUtility;
import org.apache.pdfbox.pdmodel.PDDocument;
import org.springframework.http.CacheControl;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import pl.shopivo.shared.error.BusinessRuleException;
import pl.shopivo.shipping.Shipments;

@RestController
class LabelsController {
    private final Shipments shipments;

    LabelsController(Shipments shipments) { this.shipments=shipments; }

    @PostMapping(value="/api/v1/tenants/{tenantId}/shipments/labels", produces="application/pdf")
    @PreAuthorize("@tenantAccess.can('ORDERS_READ')")
    ResponseEntity<byte[]> labels(@PathVariable UUID tenantId,@RequestBody List<UUID> ids) {
        if (ids.isEmpty() || ids.size()>25 || ids.stream().distinct().count()!=ids.size())
            throw new BusinessRuleException("LABEL_COUNT","Wybierz od 1 do 25 różnych etykiet.");
        var merger = new PDFMergerUtility();
        try (var pdf=new PDDocument(); var output=new ByteArrayOutputStream()) {
            int bytes=0;
            for (var id : ids) {
                byte[] label=shipments.label(id);
                if (label==null || label.length>5_000_000 || (bytes+=label.length)>25_000_000)
                    throw new BusinessRuleException("LABEL_SIZE","Wybierz mniejszą grupę przesyłek.");
                try (var part=Loader.loadPDF(label)) {
                    if (part.getNumberOfPages()<1 || part.getNumberOfPages()>10) throw new IOException();
                    merger.appendDocument(pdf,part);
                }
            }
            pdf.save(output);
            return ResponseEntity.ok().cacheControl(CacheControl.noStore()).body(output.toByteArray());
        } catch (IOException e) {
            throw new BusinessRuleException("LABEL_INVALID","Nie udało się połączyć etykiet PDF.");
        }
    }
}
