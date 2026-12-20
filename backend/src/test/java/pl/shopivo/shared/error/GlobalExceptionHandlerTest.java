package pl.shopivo.shared.error;

import static org.assertj.core.api.Assertions.assertThat;

import java.sql.SQLTransientConnectionException;
import org.junit.jupiter.api.Test;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.transaction.CannotCreateTransactionException;

class GlobalExceptionHandlerTest {

    private final GlobalExceptionHandler handler = new GlobalExceptionHandler();

    @Test
    void noDatabaseConnectionIsATemporary503WithRetryAfter() {
        var poolTimeout = new CannotCreateTransactionException("Could not open JPA EntityManager",
                new SQLTransientConnectionException("HikariPool-1 - Connection is not available, request timed out after 5000ms"));
        for (Exception ex : new Exception[] {poolTimeout, new DataAccessResourceFailureException("Unable to acquire JDBC Connection")}) {
            var res = handler.handleNoConnection(ex);
            assertThat(res.getStatusCode()).isEqualTo(HttpStatus.SERVICE_UNAVAILABLE);
            assertThat(res.getHeaders().getFirst(HttpHeaders.RETRY_AFTER)).isEqualTo("5");
            assertThat(res.getBody().getProperties()).containsEntry("code", "SERVICE_BUSY");
            assertThat(res.getBody().getDetail()).contains("przeciążony");
        }
    }

    @Test
    void otherFailuresStayInternalErrors() {
        var res = handler.handleUnexpected(new IllegalStateException("boom"));
        assertThat(res.getStatusCode()).isEqualTo(HttpStatus.INTERNAL_SERVER_ERROR);
        assertThat(res.getBody().getDetail()).doesNotContain("boom");
    }
}
