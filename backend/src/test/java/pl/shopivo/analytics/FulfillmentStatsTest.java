package pl.shopivo.analytics;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.Instant;
import java.time.LocalDate;
import org.junit.jupiter.api.Test;

/** The promised ship day follows the same Polish working days as the storefront ("Wyślemy …"). */
class FulfillmentStatsTest {

    @Test
    void promisedDaySkipsWeekendsHolidaysAndOrdersAfterTheHour() {
        // Tuesday 5 January 2027, 10:00 in Poland: today
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-01-05T09:00:00Z"), 0, "14:00")).isEqualTo(LocalDate.of(2027, 1, 5));
        // 14:30: after the hour; 6 January is a holiday, so Thursday
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-01-05T13:30:00Z"), 0, "14:00")).isEqualTo(LocalDate.of(2027, 1, 7));
        // Saturday before Easter: Sunday and Easter Monday are off
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-03-27T10:00:00Z"), 0, "14:00")).isEqualTo(LocalDate.of(2027, 3, 30));
        // Corpus Christi (Thursday 27 May 2027) after the hour on Wednesday
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-05-26T13:00:00Z"), 0, "14:00")).isEqualTo(LocalDate.of(2027, 5, 28));
        // 2 working days from Friday: Tuesday; 1 from Monday: Tuesday
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-01-08T09:00:00Z"), 2, "14:00")).isEqualTo(LocalDate.of(2027, 1, 12));
        assertThat(FulfillmentStats.promisedDay(Instant.parse("2027-01-11T09:00:00Z"), 1, "14:00")).isEqualTo(LocalDate.of(2027, 1, 12));
        // Christmas Eve is a day off since 2025
        assertThat(FulfillmentStats.workingDay(LocalDate.of(2026, 12, 24))).isFalse();
    }

    @Test
    void lateness_countsWorkingDaysOnly() {
        // promised Friday 8 January 2027, today Monday 11 January: one working day late
        assertThat(FulfillmentStats.workingDaysBetween(LocalDate.of(2027, 1, 8), LocalDate.of(2027, 1, 11))).isEqualTo(1);
    }
}
