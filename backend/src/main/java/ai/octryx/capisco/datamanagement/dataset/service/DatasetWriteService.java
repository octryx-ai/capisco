package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * Controlled write path for datasets (INSERT/UPDATE/DELETE): only the dataset's own table, only for administrators or
 * groups with READ_WRITE on the dataset's access list (an empty list means administrators only).
 */
@Service
public class DatasetWriteService {

    private static final Logger logger = LoggerFactory.getLogger(DatasetWriteService.class);
    private static final Pattern IDENTIFIER = Pattern.compile("^[a-zA-Z_][a-zA-Z0-9_]*$");

    private final DatasetRepository datasetRepository;
    private final ai.octryx.capisco.appbuilder.service.ApprovalPolicyService approvalPolicy;
    private final ai.octryx.capisco.tenant.TenantWriteGuard writeGuard;
    private final ai.octryx.capisco.datamanagement.undo.DataUndoService undo;

    @Autowired
    public DatasetWriteService(DatasetRepository datasetRepository,
                               ai.octryx.capisco.appbuilder.service.ApprovalPolicyService approvalPolicy,
                               ai.octryx.capisco.tenant.TenantWriteGuard writeGuard,
                               ai.octryx.capisco.datamanagement.undo.DataUndoService
                                       undo) {
        this.datasetRepository = datasetRepository;
        this.approvalPolicy = approvalPolicy;
        this.writeGuard = writeGuard;
        this.undo = undo;
    }

    private DatasetAccessGuard accessGuard = DatasetAccessGuard.OPEN;

    /** The dataset access list; always set in the application, tests that build the service by hand keep OPEN. */
    @org.springframework.beans.factory.annotation.Autowired
    public void setAccessGuard(DatasetAccessGuard accessGuard) {
        this.accessGuard = accessGuard;
    }

    public Map<String, Object> write(Long datasetId, String operation, String table,
                                     Map<String, Object> values, Map<String, Object> where) {
        return write(datasetId, operation, table, values, where, false);
    }

    /**
     * @param allowWithoutUndo carry an UPDATE or DELETE out even when there are
     *        too many rows to keep a copy of. Has to be asked for: the default
     *        refuses, so that nobody discovers afterwards that the undo they
     *        were counting on was never taken.
     */
    public Map<String, Object> write(Long datasetId, String operation, String requestedTable,
                                     Map<String, Object> values, Map<String, Object> where,
                                     boolean allowWithoutUndo) {
        Dataset dataset = datasetRepository.findById(datasetId)
                .orElseThrow(() -> new EntityNotFoundException("Dataset not found: " + datasetId));
        accessGuard.require(datasetId, DatasetAccessGuard.Need.WRITE);
        DataSource dataSource = dataset.getDataSource();
        if (dataSource == null) {
            throw new IllegalArgumentException("The dataset has no data source");
        }

        // Endpoint-side four-eyes policy: policed targets only over the approval path
        approvalPolicy.enforce(
                ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType.DATASET_WRITE,
                datasetId, dataset.getName());

        String table = ownTable(dataset, requestedTable);
        String op = operation == null ? "" : operation.trim().toUpperCase();

        String sql;
        List<Object> params = new ArrayList<>();

        switch (op) {
            case "INSERT": {
                if (values == null || values.isEmpty()) {
                    throw new IllegalArgumentException("INSERT needs values");
                }
                Map<String, Object> cols = validateColumns(values);
                StringBuilder colSql = new StringBuilder();
                StringBuilder valSql = new StringBuilder();
                for (Map.Entry<String, Object> e : cols.entrySet()) {
                    if (colSql.length() > 0) {
                        colSql.append(", ");
                        valSql.append(", ");
                    }
                    colSql.append(e.getKey());
                    valSql.append("?");
                    params.add(coerceValue(e.getValue()));
                }
                sql = "INSERT INTO " + table + " (" + colSql + ") VALUES (" + valSql + ")";
                break;
            }
            case "UPDATE": {
                if (values == null || values.isEmpty()) {
                    throw new IllegalArgumentException("UPDATE needs values");
                }
                if (where == null || where.isEmpty()) {
                    throw new IllegalArgumentException("UPDATE requires a WHERE condition");
                }
                Map<String, Object> setCols = validateColumns(values);
                Map<String, Object> whereCols = validateColumns(where);
                StringBuilder setSql = new StringBuilder();
                for (Map.Entry<String, Object> e : setCols.entrySet()) {
                    if (setSql.length() > 0) {
                        setSql.append(", ");
                    }
                    setSql.append(e.getKey()).append(" = ?");
                    params.add(coerceValue(e.getValue()));
                }
                StringBuilder whereSql = new StringBuilder();
                for (Map.Entry<String, Object> e : whereCols.entrySet()) {
                    if (whereSql.length() > 0) {
                        whereSql.append(" AND ");
                    }
                    whereSql.append(e.getKey()).append(" = ?");
                    params.add(coerceValue(e.getValue()));
                }
                sql = "UPDATE " + table + " SET " + setSql + " WHERE " + whereSql;
                break;
            }
            case "DELETE": {
                if (where == null || where.isEmpty()) {
                    throw new IllegalArgumentException("DELETE requires a WHERE condition");
                }
                Map<String, Object> whereCols = validateColumns(where);
                StringBuilder whereSql = new StringBuilder();
                for (Map.Entry<String, Object> e : whereCols.entrySet()) {
                    if (whereSql.length() > 0) {
                        whereSql.append(" AND ");
                    }
                    whereSql.append(e.getKey()).append(" = ?");
                    params.add(coerceValue(e.getValue()));
                }
                sql = "DELETE FROM " + table + " WHERE " + whereSql;
                break;
            }
            default:
                throw new IllegalArgumentException("Unknown operation: " + operation +
                        " (allowed: INSERT, UPDATE, DELETE)");
        }

        // Tenant boundary, the same place as in a flow. This path is ALWAYS
        // triggered by a logged-in user (form widget), never by a batch - hence
        // the default mode: with a user, the check applies.
        Object[] paramArray = params.toArray();
        sql = writeGuard.check(sql, paramArray, dataSource,
                ai.octryx.capisco.tenant.TenantFilterService.Mode.AUTOMATIC);

        /* The rows as they are, read BEFORE the write. */
        ai.octryx.capisco.datamanagement.undo.DataUndoService.Snapshot snapshot =
                undo.capture(dataSource, datasetId, table, op, values, where, sql,
                        currentUser(), allowWithoutUndo);

        JdbcTemplate jdbc = createJdbcTemplate(dataSource);
        logger.info("Dataset {} write: {} on table {} ({} params)", datasetId, op, table, params.size());
        int affected = jdbc.update(sql, paramArray);

        /*
         * Only now. The write is against another database on its own connection, so it can fail
         * after the rows were read - a foreign key, a check, a lock timeout.
         */
        undo.confirm(snapshot);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("operation", op);
        result.put("table", table);
        result.put("affectedRows", affected);
        if (snapshot != null) {
            result.put("undo", snapshot.asMap());
        }
        return result;
    }

    /** Whoever is writing, for the record kept with the snapshot. */
    private static String currentUser() {
        var auth = org.springframework.security.core.context.SecurityContextHolder.getContext()
                .getAuthentication();
        return auth == null || auth.getName() == null ? "unknown" : auth.getName();
    }

    /**
     * Convert ISO date/time strings into SQL types (timestamp columns do not
     * accept character varying parameters). Other values stay unchanged.
     */
    private Object coerceValue(Object value) {
        if (value instanceof String) {
            String str = ((String) value).trim();
            // Placeholder for "now" (e.g. timestamp columns on status changes)
            if ("__NOW__".equals(str)) {
                return java.sql.Timestamp.valueOf(java.time.LocalDateTime.now());
            }
            if ("__NULL__".equals(str)) {
                return null;
            }
            if (str.matches("\\d{4}-\\d{2}-\\d{2}[T ]\\d{2}:\\d{2}(:\\d{2})?(\\.\\d+)?")) {
                try {
                    return java.sql.Timestamp.valueOf(
                            java.time.LocalDateTime.parse(str.replace(' ', 'T')));
                } catch (Exception ignored) {
                    return value;
                }
            }
            if (str.matches("\\d{4}-\\d{2}-\\d{2}")) {
                try {
                    return java.sql.Date.valueOf(java.time.LocalDate.parse(str));
                } catch (Exception ignored) {
                    return value;
                }
            }
        }
        return value;
    }

    /** The only table a dataset write may touch is the dataset's own; a request naming another is refused. */
    static String ownTable(Dataset dataset, String requested) {
        String own = dataset.getTableName() == null ? "" : dataset.getTableName().trim();
        if (!OWN_TABLE.matcher(own).matches()) {
            throw new IllegalArgumentException("Dataset '" + dataset.getName() + "' names no table of its own, so it"
                    + " cannot be written to.");
        }
        if (requested != null && !requested.isBlank() && !requested.trim().equalsIgnoreCase(own)) {
            throw new IllegalArgumentException("A dataset write may only touch the dataset's own table '" + own + "'.");
        }
        return own;
    }

    private static final Pattern OWN_TABLE = Pattern.compile("^[a-zA-Z_][a-zA-Z0-9_]*(\\.[a-zA-Z_][a-zA-Z0-9_]*)?$");

    private void validateIdentifier(String identifier, String label) {
        if (identifier == null || !IDENTIFIER.matcher(identifier).matches()) {
            throw new IllegalArgumentException("Invalid " + label + ": " + identifier);
        }
    }

    private Map<String, Object> validateColumns(Map<String, Object> input) {
        Map<String, Object> out = new LinkedHashMap<>();
        for (Map.Entry<String, Object> e : input.entrySet()) {
            validateIdentifier(e.getKey(), "column name");
            out.put(e.getKey(), e.getValue());
        }
        return out;
    }

    private JdbcTemplate createJdbcTemplate(DataSource dataSource) {
        DriverManagerDataSource ds = new DriverManagerDataSource();
        ds.setDriverClassName(dataSource.getDriverClass());
        String connectionUrl;
        // One builder for every caller - see JdbcUrl for what disagreeing cost.
        // This one also only ever spoke PostgreSQL, so a write against any other
        // database built a URL that could not work.
        connectionUrl = ai.octryx.capisco.datamanagement.datasource.service.JdbcUrl.of(
                dataSource.isUseCustomUrl(), dataSource.getConnectionUrl(),
                dataSource.getDriverClass(), dataSource.getHost(), dataSource.getPort(),
                dataSource.getDatabase(), dataSource.getSchema(),
                dataSource.getAdditionalParameters());
        ds.setUrl(connectionUrl);
        ds.setUsername(dataSource.getUsername());
        String password = dataSource.getPassword();
        if (password == null || password.isEmpty()) {
            throw new RuntimeException("No password available for the data source");
        }
        ds.setPassword(password);
        return new JdbcTemplate(ds);
    }
}
