package ai.octryx.capisco.datamanagement.dataset.service;

import org.springframework.dao.QueryTimeoutException;
import java.sql.SQLException;
import java.sql.SQLTimeoutException;
import java.util.Optional;

/** User-readable query interruption with a retained technical cause, not SQL-message parsing. */
public final class QueryInterruptionException extends RuntimeException {
    public enum Code { QUERY_TIMEOUT, QUERY_CANCELLED }
    public record Diagnosis(Code code, String sqlState, String message, String errorKey, long budgetMs, long elapsedMs) {}
    private final Diagnosis diagnosis;
    public QueryInterruptionException(Diagnosis diagnosis, Throwable cause) {
        super(diagnosis.message(), cause);
        this.diagnosis = diagnosis;
    }
    public Diagnosis diagnosis() { return diagnosis; }

    public static Optional<Diagnosis> diagnose(Throwable error, long budgetMs, long elapsedMs) {
        String sqlState = null;
        boolean typedTimeout = false;
        for (int depth = 0; error != null && depth < 20; depth++, error = error.getCause()) {
            if (error instanceof QueryInterruptionException known) return Optional.of(known.diagnosis());
            if (error instanceof QueryTimeoutException || error instanceof SQLTimeoutException) typedTimeout = true;
            if (sqlState == null && error instanceof SQLException sql) sqlState = sql.getSQLState();
        }
        Code code;
        if ("57014".equals(sqlState)) {
            // Spring may translate every 57014 into QueryTimeoutException. An
            // early cancellation must not become a timeout merely due to that wrapper.
            code = budgetMs > 0 && elapsedMs >= budgetMs ? Code.QUERY_TIMEOUT : Code.QUERY_CANCELLED;
        } else if (typedTimeout && (sqlState == null || "HYT00".equals(sqlState) || "HYT01".equals(sqlState))) {
            code = Code.QUERY_TIMEOUT;
        } else return Optional.empty();
        String message = code == Code.QUERY_TIMEOUT
                ? "The query reached its time limit. Choose a smaller time window or reload."
                : "The query was stopped. Reload if needed.";
        return Optional.of(new Diagnosis(code, sqlState == null ? "" : sqlState, message,
                code == Code.QUERY_TIMEOUT ? "dataset.query.error.query_timeout" : "dataset.query.error.query_cancelled",
                Math.max(0, budgetMs), Math.max(0, elapsedMs)));
    }
}
