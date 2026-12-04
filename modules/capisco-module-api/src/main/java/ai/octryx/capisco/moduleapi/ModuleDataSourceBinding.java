package ai.octryx.capisco.moduleapi;

/**
 * A bound need: tenant-filtered and named-unfiltered readers plus schema and data source name; no raw {@code DataSource}.
 * A class with getters rather than a record, so modules compiled against older versions keep working.
 */
public class ModuleDataSourceBinding {

    /**
     * What the host supplies behind the two doors. The host implements it; a
     * module only ever sees the two methods below.
     */
    public interface Accessors {

        /** Reads with the signed-in user's tenant condition applied. */
        ModuleDataAccess tenantScoped();

        /**
         * Reads with no tenant condition at all.
         *
         * @param reason already checked to be present - the host logs it.
         */
        ModuleDataAccess unfiltered(String reason);
    }

    private final String needKey;
    private final String dataSourceName;
    private final String schema;
    private final Accessors accessors;

    public ModuleDataSourceBinding(String needKey, String dataSourceName, String schema,
                                   Accessors accessors) {
        this.needKey = needKey;
        this.dataSourceName = dataSourceName;
        this.schema = schema;
        this.accessors = accessors;
    }

    /** The module's own key for this need. */
    public String getNeedKey() { return needKey; }

    /** The registered data source the operator bound it to - for messages. */
    public String getDataSourceName() { return dataSourceName; }

    /** The schema configured on that data source, or null when it carries none. */
    public String getSchema() { return schema; }

    /**
     * Reads restricted to the tenants the signed-in user may see; administrators read everything, users without tenant nothing.
     * Fails when the bound data source does not say which column carries its tenant.
     */
    public ModuleDataAccess tenantScoped() {
        return accessors.tenantScoped();
    }

    /**
     * Reads WITHOUT a tenant condition, for master data that genuinely has none (currencies, units, status codes).
     *
     * @param reason why this data has no tenant, written to the log; the only trace an unfiltered read leaves
     * @throws IllegalArgumentException when the reason is missing or too short
     */
    public ModuleDataAccess unfiltered(String reason) {
        if (reason == null || reason.trim().length() < 20) {
            throw new IllegalArgumentException(
                    "An unfiltered read of '" + needKey + "' needs a stated reason why this data"
                    + " has no tenant. It is written to the log and it is what a reviewer of the"
                    + " module has to be able to check.");
        }
        return accessors.unfiltered(reason.trim());
    }
}
