package pl.shopivo.shared.error;

import static org.assertj.core.api.Assertions.assertThat;

import jakarta.validation.ConstraintViolation;
import jakarta.validation.Validation;
import jakarta.validation.Validator;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Locale;
import java.util.Map;
import java.util.stream.Collectors;
import org.hibernate.validator.HibernateValidator;
import org.junit.jupiter.api.Test;

/** Field errors reach the user as-is, so they are Polish whatever language the browser asks for. */
class ValidationMessagesTest {

    record Form(@NotBlank String name, @Email String email, @Size(max = 5) String code, @Size(min = 2, max = 4) String tag) {
    }

    @Test
    void builtInConstraintMessagesArePolishForAnyLocale() {
        for (Locale locale : new Locale[] {Locale.forLanguageTag("pl"), Locale.ENGLISH, Locale.GERMAN}) {
            Validator validator = Validation.byProvider(HibernateValidator.class).configure()
                    .defaultLocale(locale).buildValidatorFactory().getValidator();
            Map<String, String> messages = validator.validate(new Form(" ", "zly", "abcdefgh", "a")).stream()
                    .collect(Collectors.toMap(v -> v.getPropertyPath().toString(), ConstraintViolation::getMessage));

            assertThat(messages).containsEntry("name", "To pole jest wymagane.")
                    .containsEntry("email", "Wpisz poprawny adres e-mail.")
                    .containsEntry("code", "Za długa wartość — dozwolone maksymalnie 5.")
                    .containsEntry("tag", "Dozwolona długość: od 2 do 4.");
        }
    }
}
