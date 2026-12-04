package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.datasource.service.TrinoAccess;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.QueryLogService;
import ai.octryx.capisco.util.SecretEncryption;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.sql.*;
import java.util.*;

@Service
public class DatabaseMetadataService {
    private static final Logger logger = LoggerFactory.getLogger(DatabaseMetadataService.class);

    private final DataSourceRepository dataSourceRepository;
    private final SecretEncryption encryptionUtil;
    private final QueryLogService queryLogService;
    private final EnvironmentVariableService variables;
    private final MetadataJdbc jdbc;
    private final DataSourceStatements statements;

    @Autowired
    public DatabaseMetadataService(
            DataSourceRepository dataSourceRepository,
            SecretEncryption encryptionUtil,
            QueryLogService queryLogService,
            QueryMonitorService monitoring,
            EnvironmentVariableService variables) {
        this.variables = variables;
        this.dataSourceRepository = dataSourceRepository;
        this.encryptionUtil = encryptionUtil;
        this.queryLogService = queryLogService;
        this.jdbc = new MetadataJdbc(variables);
        this.statements = new DataSourceStatements(queryLogService, monitoring, jdbc);
    }

    /** Get all tables from a data source */
    public List<Map<String, Object>> getTables(Long dataSourceId, String password) {
        DataSource dataSource = dataSourceRepository.findById(dataSourceId)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dataSourceId));

        if (dataSource.isExternalDatabase()) {
            return getTablesFromExternalDatabase(dataSource);
        }

        List<Map<String, Object>> tables = new ArrayList<>();
        String username = jdbc.currentUsername();
        String query = "SHOW TABLES"; // Generic representation as actual query depends on database type
        QueryLog queryLog = queryLogService.createQueryLog(dataSource, username, query);

        long startTime = System.currentTimeMillis();

        try {
            try (Connection connection = jdbc.connect(dataSource, password)) {
                DatabaseMetaData metadata = connection.getMetaData();

                ResultSet rs = metadata.getTables(null, null, "%", new String[]{"TABLE", "VIEW"});

                while (rs.next()) {
                    Map<String, Object> table = new HashMap<>();
                    table.put("catalog", rs.getString("TABLE_CAT"));
                    table.put("schema", rs.getString("TABLE_SCHEM"));
                    table.put("name", rs.getString("TABLE_NAME"));
                    table.put("type", rs.getString("TABLE_TYPE"));
                    table.put("remarks", rs.getString("REMARKS"));

                    tables.add(table);
                }

                rs.close();
            }

            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQuerySuccess(queryLog, executionTime);
        } catch (ClassNotFoundException | SQLException e) {
            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQueryFailed(queryLog, e.getMessage(), executionTime);

            logger.error("Error getting tables for data source ID {}: {}", dataSourceId, e.getMessage());
            throw new RuntimeException("Failed to get tables: " + e.getMessage(), e);
        }

        return tables;
    }

    /** Get columns for a specific table */
    public List<Map<String, Object>> getTableColumns(Long dataSourceId, String schema, String tableName, String password) {
        DataSource dataSource = dataSourceRepository.findById(dataSourceId)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dataSourceId));

        if (dataSource.isExternalDatabase()) {
            return getColumnsFromExternalDatabase(dataSource, tableName);
        }

        List<Map<String, Object>> columns = new ArrayList<>();
        String username = jdbc.currentUsername();
        String query = "SHOW COLUMNS FROM " + (schema != null ? schema + "." : "") + tableName; // Generic representation
        QueryLog queryLog = queryLogService.createQueryLog(dataSource, username, query);

        long startTime = System.currentTimeMillis();

        try {
            try (Connection connection = jdbc.connect(dataSource, password)) {
                DatabaseMetaData metadata = connection.getMetaData();

                ResultSet rs = metadata.getColumns(null, schema, tableName, "%");

                while (rs.next()) {
                    Map<String, Object> column = new HashMap<>();
                    column.put("name", rs.getString("COLUMN_NAME"));
                    column.put("dataType", MetadataJdbc.dataTypeName(rs.getInt("DATA_TYPE")));
                    column.put("typeName", rs.getString("TYPE_NAME"));
                    column.put("columnSize", rs.getInt("COLUMN_SIZE"));
                    column.put("nullable", rs.getBoolean("NULLABLE"));
                    column.put("remarks", rs.getString("REMARKS"));
                    column.put("defaultValue", rs.getString("COLUMN_DEF"));

                    columns.add(column);
                }

                rs.close();
            }

            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQuerySuccess(queryLog, executionTime);
        } catch (ClassNotFoundException | SQLException e) {
            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQueryFailed(queryLog, e.getMessage(), executionTime);

            logger.error("Error getting columns for table {}.{} from data source ID {}: {}",
                    schema, tableName, dataSourceId, e.getMessage());
            throw new RuntimeException("Failed to get columns: " + e.getMessage(), e);
        }

        return columns;
    }

    /** The columns of the source as a suggestion list for the tenant column. */
    public List<Map<String, Object>> getTenantColumnCandidates(Long dataSourceId, String password) {
        DataSource dataSource = dataSourceRepository.findById(dataSourceId)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dataSourceId));

        // Without a JDBC driver the columns are not known here - the field
        // stays a text field.
        if (dataSource.getDriverClass() == null || dataSource.getDriverClass().isBlank()) {
            return List.of();
        }

        Map<String, Integer> tablesPerColumn = new LinkedHashMap<>();
        try {
            Class.forName(dataSource.getDriverClass());
            String connectionPassword = password != null && !password.isEmpty()
                    ? password : dataSource.getPassword();

            try (Connection connection = TrinoAccess.open(dataSource, variables::resolve,
                    variables.resolve(dataSource.getConnectionUrl()),
                    variables.resolve(dataSource.getUsername()),
                    variables.resolve(connectionPassword))) {
                String schema = dataSource.getSchema() != null && !dataSource.getSchema().isBlank()
                        ? dataSource.getSchema() : null;
                try (ResultSet rs = connection.getMetaData().getColumns(null, schema, "%", "%")) {
                    while (rs.next()) {
                        String name = rs.getString("COLUMN_NAME");
                        if (name != null && !name.isBlank()) {
                            tablesPerColumn.merge(name, 1, Integer::sum);
                        }
                    }
                }
            }
        } catch (ClassNotFoundException | SQLException e) {
            // No reason to let the form fail: without suggestions the field stays
            // usable, just as a text field.
            logger.warn("Tenant column suggestions for data source {} not readable: {}",
                    dataSourceId, e.getMessage());
            return List.of();
        }

        return tablesPerColumn.entrySet().stream()
                .sorted(java.util.Comparator
                        .comparing(Map.Entry<String, Integer>::getValue).reversed()
                        .thenComparing(Map.Entry::getKey))
                .map(e -> Map.<String, Object>of("name", e.getKey(), "tables", e.getValue()))
                .toList();
    }

    public List<Map<String, Object>> getQueryColumns(Long dataSourceId, String query, String password) {
        return statements.getQueryColumns(load(dataSourceId), query, password);
    }

    public Map<String, Object> validateQuery(Long dataSourceId, String query, String password) {
        return statements.validateQuery(load(dataSourceId), query, password);
    }

    /** Runs a statement with optional parameters for its question marks. */
    public Map<String, Object> executeQuery(Long dataSourceId, String query, String password, int maxRows,
                                            Object[] parameter) {
        return statements.executeQuery(load(dataSourceId), query, password, maxRows, parameter, false);
    }

    /** Runs a reading statement on a connection that cannot write; parameters fill its question marks. */
    public Map<String, Object> readQuery(Long dataSourceId, String query, int maxRows, Object[] parameter) {
        return statements.executeQuery(load(dataSourceId), query, null, maxRows, parameter, true);
    }

    private DataSource load(Long dataSourceId) {
        return dataSourceRepository.findById(dataSourceId)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + dataSourceId));
    }

    /**
     * External (non-JDBC) databases expose no table catalogue here: the
     * statement is written by hand and its columns come from the result.
     */
    private List<Map<String, Object>> getTablesFromExternalDatabase(DataSource dataSource) {
        logger.debug("No table catalogue for external database '{}'", dataSource.getExternalDatabaseName());
        return new ArrayList<>();
    }

    /** External databases expose no column catalogue either. */
    private List<Map<String, Object>> getColumnsFromExternalDatabase(DataSource dataSource, String tableName) {
        logger.debug("No column catalogue for external database '{}'", dataSource.getExternalDatabaseName());
        return new ArrayList<>();
    }

    /** Tables that exist in ALL given data sources. */
    public List<Map<String, Object>> getCommonTables(List<Long> dataSourceIds, String password) {
        return MultiSourceMetadata.commonTables(dataSourceIds, id -> getTables(id, password));
    }

    /** The union of a table's columns across the given data sources, noting type conflicts. */
    public List<Map<String, Object>> getMergedTableColumns(List<Long> dataSourceIds, String schema,
                                                           String tableName, String password) {
        return MultiSourceMetadata.mergedColumns(dataSourceIds, tableName,
                id -> getTableColumns(id, schema, tableName, password));
    }
}
