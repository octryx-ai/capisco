package ai.octryx.capisco.appbuilder.provider;

import org.springframework.http.HttpStatus;

/** A provider request that cannot be answered; {@code key} is the i18n key the page shows. */
public class PageProviderException extends RuntimeException {

    private final HttpStatus status;
    private final String key;

    public PageProviderException(HttpStatus status, String key, String message) {
        super(message);
        this.status = status;
        this.key = key;
    }

    public HttpStatus status() {
        return status;
    }

    public String key() {
        return key;
    }
}
