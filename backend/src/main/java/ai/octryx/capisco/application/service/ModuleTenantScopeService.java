package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.ModuleTenantKeyKind;
import ai.octryx.capisco.moduleapi.ModuleTenantScope;
import ai.octryx.capisco.tenant.NoTenantException;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantKeyKind;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;

import java.util.Optional;
import java.util.Set;

/**
 * Hands a module the tenant ids the signed-in user may see, for filtering its own tables.
 * Not signed in and signed in without a tenant both yield an empty set: no row.
 */
@Service
public class ModuleTenantScopeService implements ModuleTenantScope {

    private final TenantContextService tenants;

    public ModuleTenantScopeService(TenantContextService tenants) {
        this.tenants = tenants;
    }

    @Override
    public Optional<Set<String>> visibleTenantKeys(ModuleTenantKeyKind kind) {
        try {
            return tenants.visibleTenantKeys(hostKind(kind));
        } catch (AccessDeniedException seesNothing) {
            // Covers NoTenantException (signed in, no tenant) and "nobody signed
            // in". A present but empty set: the module's condition matches no row.
            return Optional.of(Set.of());
        }
    }

    @Override
    public boolean unrestricted() {
        return tenants.dataAccess() == TenantContextService.DataAccess.ALL;
    }

    /** No kind is the data id; a property kind keeps its property key (fail closed on the host side). */
    private static TenantKeyKind hostKind(ModuleTenantKeyKind kind) {
        return kind != null && kind.isProperty()
                ? TenantKeyKind.property(kind.propertyKey())
                : TenantKeyKind.DATA_ID;
    }
}
