package ai.octryx.capisco.moduleapi;

/**
 * Tenant context provided by the host. Modules depend on this interface only -
 * never on host implementations.
 */
public interface TenantContext {
    String resolveTenantIdText(String requestedTenantId);
}
