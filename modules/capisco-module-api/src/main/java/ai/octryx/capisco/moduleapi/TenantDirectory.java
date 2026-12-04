package ai.octryx.capisco.moduleapi;

import java.util.List;

/** Tenant catalogue provided by the host for modules. */
public interface TenantDirectory {
    List<TenantInfo> findAllTenants();
}
