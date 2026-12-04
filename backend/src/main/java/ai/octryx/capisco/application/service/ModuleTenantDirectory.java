package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.TenantDirectory;
import ai.octryx.capisco.moduleapi.TenantInfo;
import ai.octryx.capisco.tenant.TenantService;
import org.springframework.stereotype.Service;

import java.util.List;
import java.util.stream.Collectors;

/** Bridge host -> modules: supplies tenants as neutral TenantInfo objects. */
@Service
public class ModuleTenantDirectory implements TenantDirectory {

    private final TenantService tenantService;

    public ModuleTenantDirectory(TenantService tenantService) {
        this.tenantService = tenantService;
    }

    @Override
    public List<TenantInfo> findAllTenants() {
        return tenantService.findAllTenants().stream()
            // The data id travels as the key the business records are keyed by;
            // any other number of the tenant is a tenant property and travels
            // with the property values.
            .map(t -> new TenantInfo(t.getId(), t.getName(), t.getParentId(), t.getPropertyValues(),
                    t.getExternalKey()))
            .collect(Collectors.toList());
    }
}
