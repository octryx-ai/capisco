package ai.octryx.capisco.tenant;

import org.springframework.security.access.AccessDeniedException;

/**
 * The query is meant to run tenant-separated only ({@link TenantFilterService.Mode#ALWAYS}) - but
 * for its table it is not configured at all how it reaches a tenant.
 */
public class UnresolvedTenantBindingException extends AccessDeniedException {

    /** i18n key: no TenantBindingKind is configured for the table. */
    public static final String KEY_UNCLARIFIED = "tenantAccess.tableRelationUnknown";

    private final String key;

    public UnresolvedTenantBindingException(String message) {
        super(message);
        this.key = KEY_UNCLARIFIED;
    }

    public String getKey() {
        return key;
    }
}
