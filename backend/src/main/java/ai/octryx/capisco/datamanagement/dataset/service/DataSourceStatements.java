package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.service.JdbcResultReader;
import ai.octryx.capisco.datamanagement.datasource.service.QueryLogService;
import ai.octryx.capisco.datamanagement.datasource.service.ReadOnlyDataSource;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.Connection;
import java.sql.PreparedStatement;
import java.sql.ResultSet;
import java.sql.ResultSetMetaData;
import java.sql.SQLException;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Free statements against a data source: result columns, validation and execution. */
class DataSourceStatements {

    private static final Logger logger = LoggerFactory.getLogger(DatabaseMetadataService.class);

    private final QueryLogService queryLogService;
    private final QueryMonitorService monitoring;
    private final MetadataJdbc jdbc;

    DataSourceStatements(QueryLogService queryLogService, QueryMonitorService monitoring, MetadataJdbc jdbc) {
        this.queryLogService = queryLogService;
        this.monitoring = monitoring;
        this.jdbc = jdbc;
    }

    /** Get columns from a SQL query */
    List<Map<String, Object>> getQueryColumns(DataSource dataSource, String query, String password) {
        Long dataSourceId = dataSource.getId();

        List<Map<String, Object>> columns = new ArrayList<>();
        String username = jdbc.currentUsername();
        // Over SqlComposer: the query comes from the editor and may end with a
        // line comment - without a line break the closing parenthesis would stand
        // INSIDE the comment ("syntax error at end of input" instead of a column list).
        String limitedQuery = SqlComposer.append(
                SqlComposer.embed(query, "query_result"), "WHERE 1=0");
        QueryLog queryLog = queryLogService.createQueryLog(dataSource, username, limitedQuery);

        long startTime = System.currentTimeMillis();

        try {
            try (Connection connection = jdbc.connect(dataSource, password)) {
                try (PreparedStatement statement = connection.prepareStatement(limitedQuery)) {
                    ResultSetMetaData metadata = statement.executeQuery().getMetaData();

                    for (int i = 1; i <= metadata.getColumnCount(); i++) {
                        Map<String, Object> column = new HashMap<>();
                        column.put("name", metadata.getColumnName(i));
                        column.put("label", metadata.getColumnLabel(i));
                        column.put("dataType", MetadataJdbc.dataTypeName(metadata.getColumnType(i)));
                        column.put("typeName", metadata.getColumnTypeName(i));
                        column.put("columnSize", metadata.getColumnDisplaySize(i));
                        column.put("nullable", metadata.isNullable(i) != ResultSetMetaData.columnNoNulls);

                        columns.add(column);
                    }
                }
            }

            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQuerySuccess(queryLog, executionTime);
        } catch (ClassNotFoundException | SQLException e) {
            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQueryFailed(queryLog, e.getMessage(), executionTime);

            logger.error("Error getting columns for SQL query from data source ID {}: {}",
                    dataSourceId, e.getMessage());
            throw new RuntimeException("Failed to get columns from query: " + e.getMessage(), e);
        }

        return columns;
    }

    /** Validate a SQL query */
    Map<String, Object> validateQuery(DataSource dataSource, String query, String password) {
        Long dataSourceId = dataSource.getId();

        Map<String, Object> result = new HashMap<>();
        result.put("valid", false);

        String username = jdbc.currentUsername();
        // Over SqlComposer - see getQueryColumns: otherwise the parenthesis and the
        // LIMIT land in a line comment at the end of the query, and the check would
        // report "invalid" for a query that is fine.
        String limitedQuery = SqlComposer.append(
                SqlComposer.embed(query, "query_result"), "LIMIT 1");
        QueryLog queryLog = queryLogService.createQueryLog(dataSource, username, limitedQuery);

        long startTime = System.currentTimeMillis();

        try {
            try (Connection connection = jdbc.connect(dataSource, password)) {
                try (PreparedStatement statement = connection.prepareStatement(limitedQuery)) {
                    statement.execute();

                    result.put("valid", true);
                    result.put("message", "Query is valid.");

                    long executionTime = System.currentTimeMillis() - startTime;
                    queryLogService.markQuerySuccess(queryLog, executionTime);
                }
            }
        } catch (ClassNotFoundException | SQLException e) {
            long executionTime = System.currentTimeMillis() - startTime;
            queryLogService.markQueryFailed(queryLog, e.getMessage(), executionTime);

            logger.error("Error validating SQL query for data source ID {}: {}", dataSourceId, e.getMessage());
            result.put("message", e.getMessage());
        }

        return result;
    }

    /**
     * Runs a statement with optional parameters for its question marks, tracked by the query monitor; with
     * {@code readOnly} on a connection that cannot write ({@link ReadOnlyDataSource}).
     */
    Map<String, Object> executeQuery(DataSource dataSource, String query, String password, int maxRows,
                                     Object[] parameter, boolean readOnly) {
        Long dataSourceId = dataSource.getId();

        Map<String, Object> result = new HashMap<>();
        result.put("success", false);

        // Logged by the monitor, not queryLogService: so the query appears among the running ones and can be stopped.
        var running = monitoring.start(dataSource.getId(), dataSource.getName(), query, parameter);
        long startTime = System.currentTimeMillis();
        Integer countedRows = null;

        try {
            try (Connection connection = readOnly
                    ? ReadOnlyDataSource.guard(jdbc.connect(dataSource, password), ReadOnlyDataSource.Guard.forDriver(
                            dataSource.getDriverClass(), dataSource.getConnectionUrl()))
                    : jdbc.connect(dataSource, password)) {
                try (PreparedStatement statement = connection.prepareStatement(query)) {
                    if (maxRows > 0) {
                        statement.setMaxRows(maxRows);
                    }
                    if (parameter != null) {
                        for (int i = 0; i < parameter.length; i++) {
                            statement.setObject(i + 1, parameter[i]);
                        }
                    }
                    // Only with the statement can the query be cancelled.
                    monitoring.noteStatement(running, statement);

                    boolean isResultSet = statement.execute();
                    List<Map<String, Object>> resultData = new ArrayList<>();
                    List<Map<String, Object>> columnsMeta = new ArrayList<>();

                    if (isResultSet) {
                        try (ResultSet rs = statement.getResultSet()) {
                            ResultSetMetaData metaData = rs.getMetaData();
                            int colCount = metaData.getColumnCount();

                            for (int i = 1; i <= colCount; i++) {
                                Map<String, Object> colMeta = new HashMap<>();
                                colMeta.put("name", metaData.getColumnName(i));
                                colMeta.put("label", metaData.getColumnLabel(i));
                                colMeta.put("type", metaData.getColumnTypeName(i));
                                columnsMeta.add(colMeta);
                            }

                            while (rs.next()) {
                                Map<String, Object> row = new HashMap<>();
                                for (int i = 1; i <= colCount; i++) {
                                    Object value = JdbcResultReader.read(rs, i);
                                    row.put(metaData.getColumnLabel(i), value);
                                }
                                resultData.add(row);
                            }
                        }

                        result.put("data", resultData);
                        result.put("columns", columnsMeta);
                        result.put("rowCount", resultData.size());
                        countedRows = resultData.size();
                    } else {
                        int updateCount = statement.getUpdateCount();
                        result.put("updateCount", updateCount);
                    }

                    result.put("success", true);

                    long executionTime = System.currentTimeMillis() - startTime;
                    monitoring.finish(running, countedRows, null);
                    result.put("executionTime", executionTime);
                }
            }
        } catch (ClassNotFoundException | SQLException e) {
            monitoring.finish(running, null, e);
            logger.error("Error executing SQL query for data source ID {}: {}", dataSourceId, e.getMessage());
            result.put("error", e.getMessage());
        }

        return result;
    }
}
