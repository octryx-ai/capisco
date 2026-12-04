package ai.octryx.capisco.help;

import org.springframework.http.HttpStatus;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * An answer other than 200 with a short machine readable code, so the
 * frontend can show its own translated sentence. Turned into JSON by the
 * help controllers: {@code {"error": "...", "code": "..."}}.
 */
public class HelpException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final Long revision;

    public HelpException(HttpStatus status, String code, String message, Long revision) {
        super(message);
        this.status = status;
        this.code = code;
        this.revision = revision;
    }

    public static HelpException invalid(String message) {
        return new HelpException(HttpStatus.BAD_REQUEST, "VALIDATION", message, null);
    }

    public static HelpException notFound(String what) {
        return new HelpException(HttpStatus.NOT_FOUND, "NOT_FOUND", what + " not found", null);
    }

    public static HelpException conflict(String code, String message) {
        return new HelpException(HttpStatus.CONFLICT, code, message, null);
    }

    public static HelpException staleRevision(long current) {
        return new HelpException(HttpStatus.CONFLICT, "REVISION_CONFLICT",
                "Help page was changed; reload before saving", current);
    }

    public HttpStatus getStatus() {
        return status;
    }

    public String getCode() {
        return code;
    }

    public Map<String, Object> body() {
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("error", getMessage());
        body.put("code", code);
        if (revision != null) body.put("revision", revision);
        return body;
    }
}
