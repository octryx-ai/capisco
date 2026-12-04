package ai.octryx.capisco.banner;

import org.springframework.http.HttpStatus;

import java.util.LinkedHashMap;
import java.util.Map;

/**
 * An answer other than 200 with a short machine readable code, so the
 * frontend can show its own translated sentence. Turned into JSON by the
 * banner controllers: {@code {"error": "...", "code": "..."}}.
 */
public class BannerException extends RuntimeException {

    private final HttpStatus status;
    private final String code;
    private final Long revision;

    public BannerException(HttpStatus status, String code, String message, Long revision) {
        super(message);
        this.status = status;
        this.code = code;
        this.revision = revision;
    }

    public static BannerException invalid(String message) {
        return new BannerException(HttpStatus.BAD_REQUEST, "VALIDATION", message, null);
    }

    public static BannerException notFound() {
        return new BannerException(HttpStatus.NOT_FOUND, "NOT_FOUND", "Banner not found", null);
    }

    public static BannerException staleRevision(long current) {
        return new BannerException(HttpStatus.CONFLICT, "REVISION_CONFLICT",
                "Banner was changed; reload before saving", current);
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
