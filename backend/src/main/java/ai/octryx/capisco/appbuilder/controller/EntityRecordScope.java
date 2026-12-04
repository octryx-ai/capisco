package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.security.access.AccessDeniedException;

import java.util.Optional;
import java.util.Set;

/**
 * Tenant scope of notes and attachments: entries carry the writer's tenant, and tenant-scoped callers see only their
 * tenants. Entries without a tenant are visible only to callers reaching every tenant (fail closed).
 */
final class EntityRecordScope {

    private final TenantContextService tenants;

    EntityRecordScope(TenantContextService tenants) {
        this.tenants = tenants;
    }

    /** The visible tenant ids; empty Optional = unrestricted. A caller without any scope sees nothing. */
    Optional<Set<Long>> visible() {
        if (tenants == null) {
            return Optional.of(Set.of());
        }
        try {
            return tenants.visibleTenantIds();
        } catch (AccessDeniedException noScope) {
            return Optional.of(Set.of());
        }
    }

    boolean allows(Long recordTenant) {
        Optional<Set<Long>> mine = visible();
        return mine.isEmpty() || (recordTenant != null && mine.get().contains(recordTenant));
    }

    /** The tenant a new entry belongs to: the writer's own. */
    Long ownTenant() {
        return tenants == null ? null : tenants.getCurrentTenantId();
    }
}
