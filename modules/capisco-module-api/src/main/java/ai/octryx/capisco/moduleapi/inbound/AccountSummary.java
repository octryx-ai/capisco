package ai.octryx.capisco.moduleapi.inbound;

/**
 * One configured account of an adapter type with its scope, without settings or runtime state. Modules use it to
 * check references between their accounts, e.g. that a routing target stays in the same tenant.
 */
public record AccountSummary(long id, String name, Long tenantId, Long workspaceId, boolean enabled) {
}
