package pl.shopivo.shared;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import java.awt.image.BufferedImage;
import java.io.ByteArrayOutputStream;
import java.util.Arrays;
import java.util.Base64;
import java.util.List;
import javax.imageio.ImageIO;
import org.junit.jupiter.api.Test;
import pl.shopivo.shared.error.BusinessRuleException;

class CustomerPhotosTest {

    @Test
    void validJpegIsReEncodedAndKept() throws Exception {
        String stored = CustomerPhotos.encode(List.of(jpeg(200, 150)));
        assertThat(CustomerPhotos.read(stored)).hasSize(1);
        assertThat(ImageIO.read(new java.io.ByteArrayInputStream(Base64.getDecoder().decode(CustomerPhotos.read(stored).get(0)))).getWidth())
                .isEqualTo(200);
    }

    @Test
    void brokenTooLargeOrTooManyPhotosAreRejectedCleanly() throws Exception {
        byte[] bytes = Base64.getDecoder().decode(jpeg(200, 150));
        // A valid header with a cut-off body: the decoder fails half-way, the customer still gets INVALID_PHOTO (never a 500)
        String truncated = Base64.getEncoder().encodeToString(Arrays.copyOf(bytes, bytes.length / 3));
        for (List<String> bad : List.of(List.of(truncated), List.of("not base64 !"), List.of(Base64.getEncoder().encodeToString("GIF89a".getBytes())),
                List.of(jpeg(900, 100)), List.of(jpeg(10, 10), jpeg(10, 10), jpeg(10, 10)))) {
            assertThatThrownBy(() -> CustomerPhotos.encode(bad)).isInstanceOf(BusinessRuleException.class).hasMessageContaining("JPEG");
        }
    }

    private static String jpeg(int w, int h) throws Exception {
        var out = new ByteArrayOutputStream();
        ImageIO.write(new BufferedImage(w, h, BufferedImage.TYPE_INT_RGB), "jpg", out);
        return Base64.getEncoder().encodeToString(out.toByteArray());
    }
}
