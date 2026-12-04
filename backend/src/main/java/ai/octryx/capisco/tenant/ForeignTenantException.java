package ai.octryx.capisco.tenant;

import org.springframework.security.access.AccessDeniedException;

/** A writing statement was about to create or change a row of a FOREIGN tenant - the run aborts. */
public class ForeignTenantException extends AccessDeniedException {

    /** i18n key: the write was going into a foreign tenant. */
    public static final String KEY_FOREIGN_TENANT = "tenantWrite.foreignTenant";
    /** i18n key: the statement does not name the tenant at all. */
    public static final String KEY_WITHOUT_TENANT = "tenantWrite.tenantColumnMissing";
    /** i18n key: the statement cannot be checked against tenants. */
    public static final String KEY_NOT_VERIFIABLE = "tenantWrite.notVerifiable";
    /** i18n key: writing without a logged-in user, mode ALWAYS. */
    public static final String KEY_WITHOUT_USER = "tenantWrite.noSignedInUser";
    /** i18n key: the write was going to create a global row (tenant empty). */
    public static final String KEY_GLOBAL_ROW = "tenantWrite.globalRow";

    private final String key;

    public ForeignTenantException(String message, String key) {
        super(message);
        this.key = key;
    }

    public String getKey() {
        return key;
    }
}
