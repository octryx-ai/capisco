package ai.octryx.capisco.tenant;

/** How a single table relates to the tenant. */
public enum TenantBindingKind {

    /**
     * The table carries the tenant in a column of its own. Without a setting
     * the datasource's column applies ({@code DataSource.tenantColumn}).
     */
    OWN_COLUMN,

    /**
     * The table hangs off a table that carries the tenant, through a column of
     * its own. The condition then runs over that path.
     */
    PARENT_ROW,

    /** The table has no tenant binding - unfiltered is correct. */
    NO_TENANT,

    /**
     * Neither the one nor the other is configured.
     *
     * <p>What follows from that is decided by the mode of the query, not by
     * this enumeration - see {@link TenantFilterService.Mode}.
     */
    UNRESOLVED
}
