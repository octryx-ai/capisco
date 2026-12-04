package ai.octryx.capisco.reports;

import org.springframework.http.HttpStatus;

import java.util.Map;

/** An answer of the report endpoints other than 200: status, code and extra fields. */
public class ReportException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final Map<String, Object> extra;

    public ReportException(HttpStatus status, String code, String message) {
        this(status, code, message, Map.of());
    }

    public ReportException(HttpStatus status, String code, String message, Map<String, Object> extra) {
        super(message);
        this.status = status;
        this.code = code;
        this.extra = extra == null ? Map.of() : extra;
    }

    public HttpStatus status() {
        return status;
    }

    public String code() {
        return code;
    }

    public Map<String, Object> extra() {
        return extra;
    }
}
