package pl.shopivo.shared;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.util.Base64;
import java.util.List;
import javax.imageio.ImageIO;
import javax.imageio.stream.MemoryCacheImageInputStream;
import pl.shopivo.shared.error.BusinessRuleException;

/** Bounded, re-encoded JPEGs only. Never store client-supplied metadata or URLs. */
public final class CustomerPhotos {
    private CustomerPhotos() {}

    public static String encode(List<String> photos) {
        if (photos == null || photos.isEmpty()) return null;
        if (photos.size() > 2) throw invalid();
        return String.join(",", photos.stream().map(CustomerPhotos::jpeg).toList());
    }

    public static List<String> read(String stored) {
        return stored == null ? List.of() : List.of(stored.split(","));
    }

    private static String jpeg(String value) {
        if (value == null || value.length() > 120000) throw invalid();
        var reader = ImageIO.getImageReadersByFormatName("JPEG").next();
        try (var input = new MemoryCacheImageInputStream(new ByteArrayInputStream(Base64.getDecoder().decode(value)))) {
            reader.setInput(input, true, true);
            if (reader.getWidth(0) > 800 || reader.getHeight(0) > 800) throw invalid();
            var out = new ByteArrayOutputStream();
            if (!ImageIO.write(reader.read(0), "jpg", out) || out.size() > 180000) throw invalid();
            return Base64.getEncoder().encodeToString(out.toByteArray());
        } catch (IOException | RuntimeException e) {
            // Malformed or exotic JPEGs make the decoder throw all sorts of runtime errors: always a clean 422, never a 500
            throw invalid();
        } finally {
            reader.dispose();
        }
    }

    private static BusinessRuleException invalid() {
        return new BusinessRuleException("INVALID_PHOTO", "Dodaj maksymalnie dwa zdjęcia JPEG do 800 × 800 px.");
    }
}
