package pl.shopivo.shared.error;

import jakarta.validation.ConstraintViolationException;
import java.util.List;
import java.util.Map;
import java.util.concurrent.atomic.AtomicLong;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataAccessResourceFailureException;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.dao.OptimisticLockingFailureException;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.HttpStatusCode;
import org.springframework.http.ProblemDetail;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.transaction.CannotCreateTransactionException;
import org.springframework.security.authorization.AuthorizationDeniedException;
import org.springframework.validation.FieldError;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.bind.annotation.RestControllerAdvice;
import org.springframework.web.context.request.WebRequest;
import org.springframework.web.servlet.mvc.method.annotation.ResponseEntityExceptionHandler;

@RestControllerAdvice
public class GlobalExceptionHandler extends ResponseEntityExceptionHandler {

    private static final Logger log = LoggerFactory.getLogger(GlobalExceptionHandler.class);
    private final AtomicLong lastBusyWarning = new AtomicLong();
    private final AtomicLong busyResponses = new AtomicLong();

    @ExceptionHandler(ApiException.class)
    ResponseEntity<ProblemDetail> handleApi(ApiException ex) {
        HttpHeaders headers = new HttpHeaders();
        if (ex instanceof RateLimitedException rl) {
            headers.set(HttpHeaders.RETRY_AFTER, String.valueOf(Math.max(1, rl.retryAfter().toSeconds())));
        }
        return ResponseEntity.status(ex.status()).headers(headers).body(ProblemDetails.of(ex));
    }

    @ExceptionHandler({AccessDeniedException.class, AuthorizationDeniedException.class})
    ResponseEntity<ProblemDetail> handleAccessDenied(RuntimeException ex) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(ProblemDetails.of(HttpStatus.FORBIDDEN, "ACCESS_DENIED", "Brak uprawnień do wykonania tej operacji."));
    }

    @ExceptionHandler(OptimisticLockingFailureException.class)
    ResponseEntity<ProblemDetail> handleOptimisticLock(OptimisticLockingFailureException ex) {
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ProblemDetails.of(HttpStatus.CONFLICT,
                "CONCURRENT_MODIFICATION", "Dane zostały w międzyczasie zmienione. Odśwież stronę i spróbuj ponownie."));
    }

    /** A unique/foreign-key constraint hit by concurrent requests. Constraint names are never exposed. */
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<ProblemDetail> handleDataIntegrity(DataIntegrityViolationException ex) {
        log.info("Data integrity violation: {}", ex.getMostSpecificCause().getClass().getSimpleName());
        return ResponseEntity.status(HttpStatus.CONFLICT).body(ProblemDetails.of(HttpStatus.CONFLICT, "CONFLICT",
                "Operacja koliduje z inną, wykonaną w tym samym czasie. Odśwież stronę i spróbuj ponownie."));
    }

    @ExceptionHandler(ConstraintViolationException.class)
    ResponseEntity<ProblemDetail> handleConstraintViolation(ConstraintViolationException ex) {
        List<Map<String, String>> errors = ex.getConstraintViolations().stream()
                .map(v -> Map.of(
                        "field", v.getPropertyPath().toString(),
                        "code", v.getConstraintDescriptor().getAnnotation().annotationType().getSimpleName(),
                        "message", v.getMessage()))
                .toList();
        ProblemDetail problem = ProblemDetails.of(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "Formularz zawiera błędy.");
        problem.setProperty("errors", errors);
        return ResponseEntity.badRequest().body(problem);
    }

    @Override
    protected ResponseEntity<Object> handleMethodArgumentNotValid(MethodArgumentNotValidException ex,
            HttpHeaders headers, HttpStatusCode status, WebRequest request) {
        List<Map<String, String>> errors = ex.getBindingResult().getFieldErrors().stream()
                .map(GlobalExceptionHandler::toError)
                .toList();
        ProblemDetail problem = ProblemDetails.of(HttpStatus.BAD_REQUEST, "VALIDATION_FAILED", "Formularz zawiera błędy.");
        problem.setProperty("errors", errors);
        return ResponseEntity.badRequest().body(problem);
    }

    @Override
    protected ResponseEntity<Object> createResponseEntity(Object body, HttpHeaders headers,
            HttpStatusCode statusCode, WebRequest request) {
        if (body instanceof ProblemDetail problem && problem.getProperties() == null) {
            problem.setProperty("code", defaultCode(statusCode));
            // Framework messages are English and may echo request details — replace them with stable Polish text.
            problem.setDetail(defaultDetail(statusCode));
        }
        return super.createResponseEntity(body, headers, statusCode, request);
    }

    /**
     * No database connection within the pool timeout (overload, or the database is unreachable): a temporary state, so
     * 503 with Retry-After instead of 500, and one short warning every 10 s instead of a stack trace per request
     * (under overload the log itself would add to the load).
     */
    @ExceptionHandler({CannotCreateTransactionException.class, DataAccessResourceFailureException.class})
    ResponseEntity<ProblemDetail> handleNoConnection(Exception ex) {
        long now = System.currentTimeMillis();
        long last = lastBusyWarning.get();
        long count = busyResponses.incrementAndGet();
        if (now - last >= 10_000 && lastBusyWarning.compareAndSet(last, now)) {
            busyResponses.set(0);
            log.warn("No database connection available ({} requests answered 503 in the last period): {}", count,
                    rootMessage(ex));
        }
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE).header(HttpHeaders.RETRY_AFTER, "5")
                .body(ProblemDetails.of(HttpStatus.SERVICE_UNAVAILABLE, "SERVICE_BUSY",
                        "Serwis jest chwilowo przeciążony. Spróbuj ponownie za kilka sekund."));
    }

    private static String rootMessage(Throwable ex) {
        Throwable t = ex;
        while (t.getCause() != null && t.getCause() != t) t = t.getCause();
        return t.getClass().getSimpleName() + ": " + t.getMessage();
    }

    @ExceptionHandler(Exception.class)
    ResponseEntity<ProblemDetail> handleUnexpected(Exception ex) {
        log.error("Unhandled exception", ex);
        return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(ProblemDetails.of(HttpStatus.INTERNAL_SERVER_ERROR, "INTERNAL_ERROR",
                        "Wystąpił nieoczekiwany błąd. Spróbuj ponownie później."));
    }

    private static Map<String, String> toError(FieldError error) {
        return Map.of(
                "field", error.getField(),
                "code", error.getCode() == null ? "Invalid" : error.getCode(),
                "message", error.getDefaultMessage() == null ? "Nieprawidłowa wartość" : error.getDefaultMessage());
    }

    private static String defaultDetail(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> "Nieprawidłowe żądanie — sprawdź, czy wysłano wszystkie wymagane dane w poprawnym formacie.";
            case 404 -> "Nie znaleziono — element mógł zostać usunięty.";
            case 405 -> "Ta operacja nie jest obsługiwana.";
            case 406 -> "Nieobsługiwany format odpowiedzi.";
            case 413 -> "Przesłane dane są za duże.";
            case 415 -> "Nieobsługiwany format danych.";
            default -> status.is5xxServerError() ? "Wystąpił nieoczekiwany błąd. Spróbuj ponownie później." : "Nie udało się wykonać operacji.";
        };
    }

    private static String defaultCode(HttpStatusCode status) {
        return switch (status.value()) {
            case 400 -> "BAD_REQUEST";
            case 404 -> "NOT_FOUND";
            case 405 -> "METHOD_NOT_ALLOWED";
            case 406 -> "NOT_ACCEPTABLE";
            case 413 -> "PAYLOAD_TOO_LARGE";
            case 415 -> "UNSUPPORTED_MEDIA_TYPE";
            default -> status.is5xxServerError() ? "INTERNAL_ERROR" : "REQUEST_ERROR";
        };
    }
}
