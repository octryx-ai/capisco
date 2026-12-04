package ai.octryx.capisco.tenant;

import org.springframework.security.access.AccessDeniedException;

/** The user is logged in but has no tenant; a type of its own so the filter never treats it as an unfiltered batch run. */
public class NoTenantException extends AccessDeniedException {

    /** i18n key for the text shown to the user. */
    private final String key;

    public NoTenantException(String message, String key) {
        super(message);
        this.key = key;
    }

    public String getKey() {
        return key;
    }
}
