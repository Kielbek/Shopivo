package pl.shopivo.authentication.internal;

import pl.shopivo.shared.security.PasswordPolicy;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import org.junit.jupiter.api.Test;
import pl.shopivo.shared.error.BusinessRuleException;

class PasswordPolicyTest {

    private final PasswordPolicy policy = new PasswordPolicy();

    @Test
    void acceptsLongUncommonPassphrase() {
        assertThatCode(() -> policy.validate("zielony rower nad Wisłą", "jan@example.com")).doesNotThrowAnyException();
    }

    @Test
    void rejectsShortCommonAndEmailDerivedPasswords() {
        assertThatThrownBy(() -> policy.validate("krotkie", "a@b.pl")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> policy.validate("Password123", "a@b.pl")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> policy.validate("aaaaaaaaaaaa", "a@b.pl")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> policy.validate("kowalski-2026!", "kowalski@firma.pl")).isInstanceOf(BusinessRuleException.class);
        assertThatThrownBy(() -> policy.validate("x".repeat(129), "a@b.pl")).isInstanceOf(BusinessRuleException.class);
    }

    @Test
    void customerMinimumAndDigitDoNotChangeStaffPolicy() {
        assertThatCode(() -> policy.validateCustomer("rower7", "jan@example.org")).doesNotThrowAnyException();
        assertThatCode(() -> policy.validateCustomer("123456", "jan@example.org")).doesNotThrowAnyException();
        assertThatCode(() -> policy.validateCustomer("password123", "jan@example.org")).doesNotThrowAnyException();
        for (String invalid : new String[]{"abcd1", "rowerek", "rower123"}) {
            assertThatThrownBy(() -> policy.validateCustomer(invalid, "rower123@example.org"))
                    .isInstanceOf(BusinessRuleException.class);
        }
        assertThatThrownBy(() -> policy.validate("rower7", "jan@example.org")).isInstanceOf(BusinessRuleException.class);
    }
}
