package pl.shopivo.stores;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.net.http.HttpClient;
import java.sql.Date;
import java.time.Duration;
import java.time.LocalDate;
import java.time.ZoneId;
import java.util.List;
import java.util.Optional;
import net.javacrumbs.shedlock.spring.annotation.SchedulerLock;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.client.JdkClientHttpRequestFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Service;
import org.springframework.web.client.RestClient;
import pl.shopivo.shared.tenancy.TenantContext;
import tools.jackson.databind.JsonNode;
import tools.jackson.databind.json.JsonMapper;

/**
 * NBP table A mid rates (PLN for one unit), fetched once a day from the public NBP API
 * ({@code GET /exchangerates/tables/A/last/{n}/?format=json}). Used to convert amount thresholds of the store's main
 * currency into a customer's currency and to record, on each order in a foreign currency, the rate of the last
 * business day before the order (art. 31a ustawy o VAT).
 */
@Service
public class ExchangeRates {

    private static final Logger log = LoggerFactory.getLogger(ExchangeRates.class);
    static final ZoneId WARSAW = ZoneId.of("Europe/Warsaw");

    /** A rate: PLN for one unit of the currency, from the NBP table of that date. */
    public record Rate(String currency, LocalDate effectiveDate, BigDecimal mid, String tableNo) {
    }

    private final JdbcTemplate jdbc;
    private final JsonMapper json;
    private final RestClient http;
    private final String nbpUrl;

    ExchangeRates(JdbcTemplate jdbc, JsonMapper json, @Value("${shopivo.exchange-rates.nbp-url:https://api.nbp.pl/api}") String nbpUrl) {
        this.jdbc = jdbc;
        this.json = json;
        this.nbpUrl = nbpUrl;
        HttpClient client = HttpClient.newBuilder().connectTimeout(Duration.ofSeconds(5)).followRedirects(HttpClient.Redirect.NEVER).build();
        JdkClientHttpRequestFactory factory = new JdkClientHttpRequestFactory(client);
        factory.setReadTimeout(Duration.ofSeconds(10));
        this.http = RestClient.builder().requestFactory(factory).defaultHeader("User-Agent", "Shopivo/1.0").build();
    }

    /** Newest known rate of the currency (PLN → 1). Empty when never fetched. */
    public Optional<Rate> latest(String currency) {
        if ("PLN".equals(currency)) return Optional.of(new Rate("PLN", LocalDate.now(WARSAW), BigDecimal.ONE, "-"));
        return query("select currency, effective_date, mid, table_no from exchange_rates where currency = ? order by effective_date desc limit 1", currency);
    }

    /** The rate for the tax point {@code day}: the newest table published before that day. PLN → empty (no rate needed). */
    public Optional<Rate> forTaxPoint(String currency, LocalDate day) {
        if ("PLN".equals(currency)) return Optional.empty();
        return query("select currency, effective_date, mid, table_no from exchange_rates where currency = ? and effective_date < ? "
                + "order by effective_date desc limit 1", currency, Date.valueOf(day));
    }

    /**
     * {@code minor} of {@code from} expressed in {@code to} at the newest rates (cross rate through PLN), rounded up to a
     * whole unit — for thresholds such as "free delivery from". Empty when a rate is missing.
     */
    public Optional<Long> convertThreshold(long minor, String from, String to) {
        if (from.equals(to)) return Optional.of(minor);
        Optional<Rate> a = latest(from);
        Optional<Rate> b = latest(to);
        if (a.isEmpty() || b.isEmpty()) return Optional.empty();
        BigDecimal value = BigDecimal.valueOf(minor).multiply(a.get().mid()).divide(b.get().mid(), 0, RoundingMode.UP);
        long whole = value.divide(BigDecimal.valueOf(100), 0, RoundingMode.UP).longValueExact() * 100;
        return Optional.of(whole);
    }

    /** An amount at the newest rates (for statistics kept in the main currency); empty without a rate. */
    public Optional<Long> convert(long minor, String from, String to) {
        if (from.equals(to)) return Optional.of(minor);
        Optional<Rate> a = latest(from);
        Optional<Rate> b = latest(to);
        if (a.isEmpty() || b.isEmpty()) return Optional.empty();
        return Optional.of(BigDecimal.valueOf(minor).multiply(a.get().mid()).divide(b.get().mid(), 0, RoundingMode.HALF_UP).longValueExact());
    }

    /** Daily, after NBP publishes table A (between 11:45 and 12:15 on business days); also catches up missed days. */
    @Scheduled(cron = "${shopivo.exchange-rates.cron:0 20 12,16 * * MON-FRI}", zone = "Europe/Warsaw")
    @SchedulerLock(name = "exchange-rates.fetch", lockAtMostFor = "PT5M")
    void scheduledFetch() {
        if (nbpUrl.isBlank()) return;
        try {
            int saved = fetch(10);
            int filled = TenantContext.callAsSystem(this::fillOrderRates);
            log.info("NBP rates: {} saved, {} orders got their rate", saved, filled);
        } catch (RuntimeException e) {
            log.warn("NBP rates not fetched: {}", e.getClass().getSimpleName());
        }
    }

    /** Fetches the last {@code tables} tables and stores the rates it does not have yet. Returns how many were new. */
    public int fetch(int tables) {
        String body = http.get().uri(nbpUrl + "/exchangerates/tables/A/last/" + tables + "/?format=json")
                .header("Accept", "application/json").retrieve().body(String.class);
        return save(json.readTree(body == null ? "[]" : body));
    }

    int save(JsonNode tables) {
        int saved = 0;
        for (JsonNode table : tables) {
            String no = table.path("no").asString("");
            LocalDate date = LocalDate.parse(table.path("effectiveDate").asString());
            for (JsonNode r : table.path("rates")) {
                String code = r.path("code").asString("");
                if (!code.matches("[A-Z]{3}") || !r.path("mid").isNumber()) continue;
                saved += jdbc.update("insert into exchange_rates (currency, effective_date, mid, table_no) values (?, ?, ?, ?) on conflict do nothing",
                        code, Date.valueOf(date), r.path("mid").decimalValue(), no);
            }
        }
        return saved;
    }

    /** Factor from {@code currency} to {@code main} at the newest rates (1 for the same currency); empty without a rate. */
    public Optional<BigDecimal> factor(String currency, String main) {
        if (currency.equals(main)) return Optional.of(BigDecimal.ONE);
        Optional<Rate> a = latest(currency);
        Optional<Rate> b = latest(main);
        if (a.isEmpty() || b.isEmpty()) return Optional.empty();
        return Optional.of(a.get().mid().divide(b.get().mid(), 8, RoundingMode.HALF_UP));
    }

    /**
     * Orders in a foreign currency still without a rate (NBP did not answer at the time) get it now: the tax-point rate
     * and the factor to the store's main currency. Across stores.
     */
    public int fillOrderRates() {
        jdbc.update("""
                update orders o set main_rate = round(c.mid / m.mid, 8)
                from stores t, lateral (select mid from exchange_rates e where e.currency = o.currency
                                         and e.effective_date <= (o.created_at at time zone 'Europe/Warsaw')::date
                                         order by e.effective_date desc limit 1) c,
                     lateral (select case when t.default_currency = 'PLN' then 1::numeric else
                                (select mid from exchange_rates e where e.currency = t.default_currency
                                 and e.effective_date <= (o.created_at at time zone 'Europe/Warsaw')::date
                                 order by e.effective_date desc limit 1) end as mid) m
                where t.tenant_id = o.tenant_id and o.main_rate is null and m.mid is not null and o.created_at > now() - interval '60 days'
                """);
        return jdbc.update("""
                update orders o set (exchange_rate, exchange_rate_date, exchange_rate_table) =
                    (select e.mid, e.effective_date, e.table_no from exchange_rates e
                     where e.currency = o.currency and e.effective_date < (o.created_at at time zone 'Europe/Warsaw')::date
                     order by e.effective_date desc limit 1)
                where o.currency <> 'PLN' and o.exchange_rate is null and o.created_at > now() - interval '60 days'
                  and exists (select 1 from exchange_rates e
                              where e.currency = o.currency and e.effective_date < (o.created_at at time zone 'Europe/Warsaw')::date)
                """);
    }

    private Optional<Rate> query(String sql, Object... args) {
        List<Rate> rows = jdbc.query(sql, (rs, i) -> new Rate(rs.getString(1), rs.getDate(2).toLocalDate(), rs.getBigDecimal(3), rs.getString(4)), args);
        return rows.stream().findFirst();
    }
}
