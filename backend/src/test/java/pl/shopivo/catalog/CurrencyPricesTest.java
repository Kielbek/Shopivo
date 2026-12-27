package pl.shopivo.catalog;

import static org.assertj.core.api.Assertions.assertThat;

import java.math.BigDecimal;
import org.junit.jupiter.api.Test;

/** Converting a main-currency price at NBP rates, with the merchant's rounding. */
class CurrencyPricesTest {

    private static final BigDecimal PLN = BigDecimal.ONE;
    private static final BigDecimal EUR = new BigDecimal("4.2735");

    @Test
    void roundsAsChosen() {
        // 129.00 zł = 30.186... EUR
        assertThat(CurrencyPrices.convert(12_900, PLN, EUR, CurrencyPrices.Rounding.NONE)).isEqualTo(3_019);
        assertThat(CurrencyPrices.convert(12_900, PLN, EUR, CurrencyPrices.Rounding.WHOLE)).isEqualTo(3_000);
        assertThat(CurrencyPrices.convert(12_900, PLN, EUR, CurrencyPrices.Rounding.NINETY_NINE)).isEqualTo(3_099);
        // never below the smallest price of each rounding
        assertThat(CurrencyPrices.convert(1, PLN, EUR, CurrencyPrices.Rounding.NONE)).isEqualTo(1);
        assertThat(CurrencyPrices.convert(100, PLN, EUR, CurrencyPrices.Rounding.WHOLE)).isEqualTo(100);
        assertThat(CurrencyPrices.convert(100, PLN, EUR, CurrencyPrices.Rounding.NINETY_NINE)).isEqualTo(99);
        // an exact whole amount: 25.00 → 24.99 (.99 just below that whole unit)
        assertThat(CurrencyPrices.convert(10_000, PLN, new BigDecimal("4"), CurrencyPrices.Rounding.NINETY_NINE)).isEqualTo(2_499);
    }
}
