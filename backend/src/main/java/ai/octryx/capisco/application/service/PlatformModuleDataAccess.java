package ai.octryx.capisco.application.service;

import ai.octryx.capisco.moduleapi.ModuleDataAccess;
import ai.octryx.capisco.moduleapi.ModuleRowHandler;
import ai.octryx.capisco.moduleapi.ModuleRowMapper;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.tenant.TenantFilterService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.RowCallbackHandler;
import org.springframework.jdbc.core.namedparam.NamedParameterJdbcTemplate;

import java.util.List;
import java.util.Map;

/**
 * What a module reads through: its SQL plus the platform's tenant condition ({@link TenantFilterService}, mode
 * {@code ALWAYS}) on the platform's pool. No user or an unanchored statement is refused, never run unfiltered.
 */
class PlatformModuleDataAccess implements ModuleDataAccess {

    private static final Logger log = LoggerFactory.getLogger(PlatformModuleDataAccess.class);

    private final String needKey;
    private final DataSource source;
    private final NamedParameterJdbcTemplate jdbc;
    private final TenantFilterService tenantFilter;

    /** null for the tenant-scoped accessor; the stated reason for the unfiltered one. */
    private final String unfilteredReason;

    private PlatformModuleDataAccess(String needKey, DataSource source,
                                     NamedParameterJdbcTemplate jdbc,
                                     TenantFilterService tenantFilter, String unfilteredReason) {
        this.needKey = needKey;
        this.source = source;
        this.jdbc = jdbc;
        this.tenantFilter = tenantFilter;
        this.unfilteredReason = unfilteredReason;
    }

    /**
     * The tenant-scoped accessor.
     * 
     * @throws IllegalStateException when the bound data source names no tenant column, for every caller
     */
    static PlatformModuleDataAccess tenantScoped(String needKey, DataSource source,
                                                 NamedParameterJdbcTemplate jdbc,
                                                 TenantFilterService tenantFilter) {
        String column = source == null ? null : source.getTenantColumn();
        if (column == null || column.isBlank()) {
            throw new IllegalStateException("The data source '"
                    + (source == null ? "?" : source.getName()) + "' bound to '" + needKey
                    + "' does not say which column carries the tenant, so a tenant-scoped read"
                    + " cannot be separated. An administrator has to set the tenant column (and"
                    + " its key kind) on the data source, under Data Management -> Data Sources."
                    + " Until then this module reads nothing rather than everything.");
        }
        return new PlatformModuleDataAccess(needKey, source, jdbc, tenantFilter, null);
    }

    static PlatformModuleDataAccess unfiltered(String needKey, DataSource source,
                                               NamedParameterJdbcTemplate jdbc, String reason) {
        return new PlatformModuleDataAccess(needKey, source, jdbc, null, reason);
    }

    /**
     * The tenant condition, or the stated reason there is none (the unfiltered read is logged at DEBUG).
     * Package-private so {@code ModuleReadIsSeparatedTest} can check the statement text.
     */
    String apply(String sql) {
        /*
         * Before anything else: this binding only reads (PostgreSQL also writes through queries, e.g. INSERT ... RETURNING).
         */
        ModuleReadGuard.requireRead(sql, needKey);

        if (unfilteredReason != null) {
            log.debug("Module data source '{}' read WITHOUT a tenant condition: {}",
                    needKey, unfilteredReason);
            return sql;
        }
        return tenantFilter.apply(sql, source, TenantFilterService.Mode.ALWAYS);
    }

    @Override
    public <T> List<T> query(String sql, Map<String, ?> parameters, ModuleRowMapper<T> mapper) {
        return jdbc.query(apply(sql), parameters(parameters), (rs, rowNumber) -> mapper.map(rs));
    }

    @Override
    public void forEachRow(String sql, Map<String, ?> parameters, ModuleRowHandler handler) {
        jdbc.query(apply(sql), parameters(parameters), (RowCallbackHandler) handler::row);
    }

    @Override
    public List<Map<String, Object>> rows(String sql, Map<String, ?> parameters) {
        return jdbc.queryForList(apply(sql), parameters(parameters));
    }

    @Override
    public <T> T value(String sql, Map<String, ?> parameters, Class<T> type) {
        List<T> rows = jdbc.queryForList(apply(sql), parameters(parameters), type);
        return rows.isEmpty() ? null : rows.get(0);
    }

    /** {@code Map<String, ?>} in the SPI, {@code Map<String, ?>} in Spring - one cast, here. */
    @SuppressWarnings("unchecked")
    private static Map<String, Object> parameters(Map<String, ?> parameters) {
        return parameters == null ? Map.of() : (Map<String, Object>) parameters;
    }
}
