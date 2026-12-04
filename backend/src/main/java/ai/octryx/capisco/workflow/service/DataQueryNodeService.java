package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.appbuilder.query.SqlTemplateFiller;
import ai.octryx.capisco.datamanagement.dataset.service.DatabaseMetadataService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.tenant.TenantWriteGuard;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Runs data query nodes: SQL against a data source, read or write, always through the tenant filter or write guard.
 */
@Service
public class DataQueryNodeService {

    private static final Logger logger = LoggerFactory.getLogger(DataQueryNodeService.class);
    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)}");

    @Autowired
    private DirectQueryService directQueryService;

    @Autowired
    private TenantFilterService tenantFilter;

    @Autowired
    private TenantWriteGuard writeGuard;

    @Autowired
    private DataSourceRepository dataSourceRepository;

    @Autowired
    private DatabaseMetadataService databaseMetadataService;

    /**
     * Expects dataSourceId, query and optionally maxRows, mode, parameters and identifiers.
     * The run's tenant scope carries the statement when no session does (a step after a pause).
     */
    public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
        return TenantContextService.withRunScope(runScope(variables), () -> executeInScope(configuration, variables));
    }

    /** The run's scope from its engine context; null outside a run. */
    static TenantScopeSnapshot runScope(Map<String, Object> variables) {
        if (variables != null && variables.get("_context") instanceof Map<?, ?> context) {
            @SuppressWarnings("unchecked")
            Map<String, Object> typed = (Map<String, Object>) context;
            return TenantScopeSnapshot.fromContext(typed);
        }
        return null;
    }

    private Map<String, Object> executeInScope(Map<String, Object> configuration, Map<String, Object> variables) {
        if (configuration == null) {
            return failure("Missing configuration");
        }
        Object dsIdObj = configuration.get("dataSourceId");
        Object queryObj = configuration.get("query");
        int maxRows = configuration.get("maxRows") instanceof Number n ? n.intValue() : 0;
        if (!(dsIdObj instanceof Number) || queryObj == null) {
            return failure("Missing dataSourceId or query");
        }
        Long dataSourceId = ((Number) dsIdObj).longValue();
        String sql = String.valueOf(queryObj);

        // Table and column names cannot be parameters, so #{name} takes only plain identifiers.
        if (configuration.get("identifiers") instanceof Map<?, ?> identifier && !identifier.isEmpty()) {
            for (Map.Entry<?, ?> entry : identifier.entrySet()) {
                String name = String.valueOf(entry.getKey());
                Object raw = WorkflowValueResolver.resolve(entry.getValue(), variables);
                String value = raw == null ? "" : String.valueOf(raw).trim();
                if (!value.matches("^[A-Za-z_][A-Za-z0-9_]*$")) {
                    return failure("Invalid identifier for '" + name + "': " + (value.isEmpty() ? "empty" : value));
                }
                sql = sql.replace("#{" + name + "}", value);
            }
        }

        Optional<DataSource> dsOpt = dataSourceRepository.findById(dataSourceId);
        if (dsOpt.isEmpty()) {
            return failure("DataSource not found: " + dataSourceId);
        }
        DataSource ds = dsOpt.get();
        String finalSql = interpolateSql(sql, variables, SqlTemplateFiller.Dialect.of(ds.getDriverClass(), ds.getConnectionUrl()));
        // The flow's kind decides the tenant mode (user flow filters, system run does not); the node may override.
        var tenantMode = TenantFilterService.modeFor(configuration, variables);

        try {
            Object[] parameters = parameters(configuration, variables);
            if (Boolean.TRUE.equals(configuration.get("_dryRunDiscard"))) {
                // A discarded statement passes the same tenant filter and write guard as a real one.
                String raw = parameters != null ? sql : finalSql;
                Object[] values = parameters != null ? parameters : new Object[0];
                List<Map<String, Object>> rows = directQueryService.queryAndDiscard(
                        ds, tenantScoped(raw, parameters, ds, tenantMode), values);
                Map<String, Object> result = new HashMap<>();
                result.put("success", true);
                result.put("data", rows);
                result.put("rowCount", rows.size());
                result.put("simulated", true);
                return result;
            }

            // Writes report the affected rows, which optimistic locking relies on; the write guard applies.
            if ("write".equalsIgnoreCase(String.valueOf(configuration.get("mode")))) {
                Map<String, Object> result = new HashMap<>();
                int affected;
                if (parameters != null) {
                    affected = directQueryService.update(ds, writeGuard.check(sql, parameters, ds, tenantMode), parameters);
                    result.put("parameters", parameters.length);
                } else {
                    affected = directQueryService.update(ds, writeGuard.check(finalSql, new Object[0], ds, tenantMode));
                }
                result.put("success", true);
                result.put("updateCount", affected);
                result.put("changed", affected > 0);
                return result;
            }

            // With parameters the statement stays as written (sql); without, the interpolated text runs.
            String raw = parameters != null ? sql : finalSql;
            boolean writing = TenantWriteGuard.isWriting(raw);
            String statement = tenantScoped(raw, parameters, ds, tenantMode);
            Object[] values = parameters != null ? parameters : new Object[0];
            // Decided on the text, not on mode (UPDATE ... RETURNING may be configured as a read); a pure read runs
            // on a connection that cannot write.
            if (DataSourceType.EXTERNAL_DATABASE.equals(ds.getSourceType())) {
                List<Map<String, Object>> rows = writing
                        ? directQueryService.query(ds, statement, values)
                        : directQueryService.read(ds, statement, values);
                Map<String, Object> result = new HashMap<>();
                result.put("success", true);
                result.put("data", rows);
                result.put("rowCount", rows != null ? rows.size() : 0);
                if (parameters != null) result.put("parameters", parameters.length);
                return result;
            }
            Map<String, Object> exec = writing
                    ? databaseMetadataService.executeQuery(dataSourceId, statement, null, maxRows, parameters)
                    : databaseMetadataService.readQuery(dataSourceId, statement, maxRows, parameters);
            if (parameters != null) exec.put("parameters", parameters.length);
            exec.putIfAbsent("success", true);
            return exec;
        } catch (Exception e) {
            logger.error("DataQuery node execution failed for datasource {}: {}", dataSourceId, e.getMessage(), e);
            return failure(e.getMessage());
        }
    }

    /** The statement restricted to the caller's tenants: writes through the write guard, reads through the filter. */
    private String tenantScoped(String raw, Object[] parameters, DataSource ds, TenantFilterService.Mode tenantMode) {
        return TenantWriteGuard.isWriting(raw) ? writeGuard.check(raw, parameters, ds, tenantMode)
                : tenantFilter.apply(raw, ds, tenantMode);
    }

    /** Resolved values of the "parameters" list, or null when there are none. */
    private static Object[] parameters(Map<String, Object> configuration, Map<String, Object> variables) {
        if (configuration.get("parameters") instanceof List<?> raw && !raw.isEmpty()) {
            return raw.stream().map(w -> WorkflowValueResolver.resolve(w, variables)).toArray();
        }
        return null;
    }

    /**
     * Substitutes ${path} placeholders as values escaped for the dialect, read with the dialect's tokenizer: inside
     * a string literal as escaped text, bare as a literal, inside a quoted name refused.
     */
    String interpolateSql(String sql, Map<String, Object> variables, SqlTemplateFiller.Dialect dialect) {
        if (sql == null || variables == null || variables.isEmpty()) {
            return sql;
        }
        return SqlTemplateFiller.fill(sql, PLACEHOLDER,
                m -> new SqlTemplateFiller.Value(WorkflowValueResolver.value(variables, m.group(1)), true),
                dialect, (value, d) -> toSqlLiteral(value.value(), d));
    }

    /** Escapes every text, including one that already looks quoted, so an input cannot become SQL. */
    private static String toSqlLiteral(Object value, SqlTemplateFiller.Dialect dialect) {
        if (value == null) return "NULL";
        if (value instanceof Number || value instanceof Boolean) {
            return String.valueOf(value);
        }
        String hex = SqlTemplateFiller.hexLiteral(value instanceof String ? value : null, dialect);
        return hex != null ? hex : "'" + SqlTemplateFiller.escape(String.valueOf(value), dialect) + "'";
    }

    private static Map<String, Object> failure(String error) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);
        result.put("error", error);
        return result;
    }
}
