package pl.shopivo.shared.cache;

import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.Supplier;
import org.springframework.transaction.TransactionExecution;
import org.springframework.transaction.TransactionExecutionListener;
import org.springframework.stereotype.Component;
import org.springframework.web.context.request.RequestAttributes;
import org.springframework.web.context.request.RequestContextHolder;
import pl.shopivo.shared.tenancy.TenantContext;

/**
 * Values read several times while one HTTP request is handled — the store, its settings and preferences (a cart or a
 * checkout reads them 3–6 times). The first read goes to the database; the rest of the request gets the same value.
 *
 * <p>Never stale: the memo lives only as long as the request, it is emptied when any read-write transaction ends
 * (commit or rollback, see {@link Clearing}) and by the services that write these values ({@link #clear()}), so a
 * write is seen by the next read. Outside an HTTP request (jobs, events) nothing is remembered. Values must be
 * immutable (records).
 */
public final class RequestMemo {

    private static final String ATTRIBUTE = RequestMemo.class.getName();

    private RequestMemo() {
    }

    /** The value remembered under {@code name} for the current store in this request, or the loader's result. */
    @SuppressWarnings("unchecked")
    public static <T> T get(String name, Supplier<T> loader) {
        Map<String, Object> memo = memo();
        if (memo == null) return loader.get();
        String key = name + ':' + TenantContext.tenantId().map(Object::toString).orElse("-") + (TenantContext.isSystem() ? ":system" : "");
        Object hit = memo.get(key);
        if (hit != null) return (T) hit;
        T loaded = loader.get();
        if (loaded != null) memo.put(key, loaded);
        return loaded;
    }

    /** Forgets everything remembered in this request (called by the services that write remembered values). */
    public static void clear() {
        Map<String, Object> memo = memo();
        if (memo != null) memo.clear();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> memo() {
        RequestAttributes request = RequestContextHolder.getRequestAttributes();
        if (request == null) return null;
        Map<String, Object> memo = (Map<String, Object>) request.getAttribute(ATTRIBUTE, RequestAttributes.SCOPE_REQUEST);
        if (memo == null) {
            memo = new ConcurrentHashMap<>();
            request.setAttribute(ATTRIBUTE, memo, RequestAttributes.SCOPE_REQUEST);
        }
        return memo;
    }

    /** Empties the memo after every read-write transaction, whatever it wrote (registered with the transaction manager). */
    @Component
    static class Clearing implements TransactionExecutionListener {

        @Override
        public void afterCommit(TransactionExecution transaction, Throwable commitFailure) {
            if (!transaction.isReadOnly()) clear();
        }

        @Override
        public void afterRollback(TransactionExecution transaction, Throwable rollbackFailure) {
            if (!transaction.isReadOnly()) clear();
        }
    }
}
