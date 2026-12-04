package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantFilterService;
import ai.octryx.capisco.tenant.TenantWriteGuard;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Insert or update in one step: the update runs first and an insert follows only when it hit no row.
 */
@Service
public class UpsertNodeService {

    private static final Logger logger = LoggerFactory.getLogger(UpsertNodeService.class);

    private final DataSourceRepository dataSourceRepository;
    private final DirectQueryService directQueryService;
    private final TenantWriteGuard writeGuard;

    public UpsertNodeService(DataSourceRepository dataSourceRepository, DirectQueryService directQueryService,
                             TenantWriteGuard writeGuard) {
        this.dataSourceRepository = dataSourceRepository;
        this.directQueryService = directQueryService;
        this.writeGuard = writeGuard;
    }

    /** Configuration: dataSourceId, table, keyColumns (list) and values (field to value, may hold placeholders). */
    public Map<String, Object> execute(Map<String, Object> configuration, Map<String, Object> variables) {
        return TenantContextService.withRunScope(
                DataQueryNodeService.runScope(variables), () -> executeInScope(configuration, variables));
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> executeInScope(Map<String, Object> configuration, Map<String, Object> variables) {
        Map<String, Object> result = new LinkedHashMap<>();
        try {
            Object dsIdObj = configuration.get("dataSourceId");
            String table = text(configuration.get("table"));
            if (!(dsIdObj instanceof Number) || table == null || table.isBlank()) {
                return error(result, "dataSourceId and table are mandatory");
            }
            List<String> keyColumns = new ArrayList<>();
            if (configuration.get("keyColumns") instanceof List<?> l) {
                l.forEach(k -> keyColumns.add(String.valueOf(k)));
            }
            if (keyColumns.isEmpty()) {
                return error(result, "keyColumns is missing - without a key one cannot decide "
                        + "whether to update or to insert");
            }
            Map<String, Object> values = configuration.get("values") instanceof Map
                    ? new LinkedHashMap<>((Map<String, Object>) configuration.get("values"))
                    : new LinkedHashMap<>();
            if (values.isEmpty()) {
                return error(result, "values is missing - there is nothing to write");
            }
            values.replaceAll((field, value) -> WorkflowValueResolver.resolve(value, variables));

            DataSource ds = dataSourceRepository.findById(((Number) dsIdObj).longValue())
                    .orElseThrow(() -> new IllegalArgumentException("Data source not found: " + dsIdObj));

            for (String column : keyColumns) {
                if (!values.containsKey(column)) {
                    return error(result, "Key column '" + column + "' is missing from values");
                }
            }

            List<String> setParts = new ArrayList<>();
            List<Object> parameter = new ArrayList<>();
            values.forEach((field, value) -> {
                if (!keyColumns.contains(field)) {
                    setParts.add(field + " = ?");
                    parameter.add(value);
                }
            });
            // Same tenant boundary as the data query node.
            var tenantMode = TenantFilterService.modeFor(configuration, variables);

            int affected = 0;
            if (!setParts.isEmpty()) {
                List<String> whereParts = new ArrayList<>();
                keyColumns.forEach(column -> {
                    whereParts.add(column + " = ?");
                    parameter.add(values.get(column));
                });
                String sql = "UPDATE " + table + " SET " + String.join(", ", setParts)
                        + " WHERE " + String.join(" AND ", whereParts);
                Object[] valueSequence = parameter.toArray();
                affected = directQueryService.update(ds,
                        writeGuard.check(sql, valueSequence, ds, tenantMode), valueSequence);
            }

            if (affected > 0) {
                result.put("success", true);
                result.put("operation", "update");
                result.put("updateCount", affected);
                return result;
            }

            List<String> columns = new ArrayList<>(values.keySet());
            String placeholder = String.join(", ", columns.stream().map(x -> "?").toList());
            String insertSql = "INSERT INTO " + table + " (" + String.join(", ", columns)
                    + ") VALUES (" + placeholder + ")";
            Object[] insertValues = columns.stream().map(values::get).toArray();
            int inserted = directQueryService.update(ds,
                    writeGuard.check(insertSql, insertValues, ds, tenantMode), insertValues);

            result.put("success", true);
            result.put("operation", "insert");
            result.put("updateCount", inserted);
            return result;
        } catch (Exception e) {
            logger.error("Upsert failed: {}", e.getMessage());
            return error(result, e.getMessage());
        }
    }

    private Map<String, Object> error(Map<String, Object> result, String message) {
        result.put("success", false);
        result.put("error", message);
        return result;
    }

    private static String text(Object o) {
        return o != null ? String.valueOf(o) : null;
    }
}
