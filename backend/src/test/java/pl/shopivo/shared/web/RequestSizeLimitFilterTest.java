package pl.shopivo.shared.web;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** Every multipart upload endpoint gets the upload limit; other API calls keep the small JSON limit. */
class RequestSizeLimitFilterTest {

    private static boolean upload(String path) {
        return RequestSizeLimitFilter.UPLOAD.matcher("/api/v1/tenants/t1/" + path).matches();
    }

    @Test
    void uploadEndpointsGetTheLargerLimit() {
        assertThat(upload("products/p1/images")).isTrue();
        assertThat(upload("products/import")).isTrue();
        assertThat(upload("products/import/preview")).isTrue();
        assertThat(upload("categories/c1/image")).isTrue();
        assertThat(upload("content/e1/images")).isTrue();
        assertThat(upload("theme/images")).isTrue();
        assertThat(upload("newsletter/campaigns/k1/image")).isTrue();
    }

    @Test
    void otherEndpointsDoNot() {
        assertThat(upload("products")).isFalse();
        assertThat(upload("content/e1")).isFalse();
        assertThat(upload("newsletter/campaigns/k1/send")).isFalse();
        assertThat(upload("content/e1/images/i1")).isFalse();
    }
}
