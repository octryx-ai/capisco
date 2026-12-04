package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.dataset.dto.QueryResultDTO;
import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.datamanagement.datasource.service.JdbcUrl;
import ai.octryx.capisco.datamanagement.datasource.service.PooledDataSourceProvider;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.IntSupplier;

/** Connections, audit log and the external and multi-source execution paths of {@link DatasetQueryService}. */
class DatasetQueryRunner {

    private static final Logger logger = LoggerFactory.getLogger(DatasetQueryService.class);

    static final int MAX_EXECUTION_TIME_MS = 30000;

    private final QueryLogRepository queryLogRepository;
    private final DirectQueryService directQueries;
    private final MonitoredJdbc monitored;
    private final PooledDataSourceProvider pools;
    private final IntSupplier maxRows;
    private final IntSupplier fetchSize;

    DatasetQueryRunner(QueryLogRepository queryLogRepository, DirectQueryService directQueries,
                       MonitoredJdbc monitored, PooledDataSourceProvider pools,
                       IntSupplier maxRows, IntSupplier fetchSize) {
        this.queryLogRepository = queryLogRepository;
        this.directQueries = directQueries;
        this.monitored = monitored;
        this.pools = pools;
        this.maxRows = maxRows;
        this.fetchSize = fetchSize;
    }

    /** A pooled, read-only JDBC template for an internal data source, capped at max rows and the server timeout. */
    JdbcTemplate createJdbcTemplate(DataSource dataSource) {
        try {
            String connectionUrl = dataSource.isUseCustomUrl()
                    ? dataSource.getConnectionUrl()
                    : buildConnectionUrl(dataSource);

            // Trino without TLS demands an empty password, every other driver needs one.
            String password = dataSource.getPassword();
            boolean isTrino = dataSource.getDriverClass() != null
                    && dataSource.getDriverClass().toLowerCase().contains("trino");
            if ((password == null || password.isEmpty()) && !isTrino) {
                throw new RuntimeException("No password available for database connection");
            }

            JdbcTemplate template = new JdbcTemplate(
                    pools.forReading(dataSource, connectionUrl, dataSource.getUsername(), password));
            // Last safeguard: even without an SQL LIMIT the driver returns at most maxRows rows.
            template.setMaxRows(maxRows.getAsInt());
            template.setFetchSize(fetchSize.getAsInt());
            template.setQueryTimeout(MAX_EXECUTION_TIME_MS / 1000);
            return template;
        } catch (Exception e) {
            logger.error("Failed to create JDBC template for data source: {}", dataSource.getName(), e);
            throw new RuntimeException("Failed to connect to data source: " + e.getMessage(), e);
        }
    }

    private String buildConnectionUrl(DataSource dataSource) {
        return JdbcUrl.of(
                dataSource.isUseCustomUrl(), dataSource.getConnectionUrl(),
                dataSource.getDriverClass(), dataSource.getHost(), dataSource.getPort(),
                dataSource.getDatabase(), dataSource.getSchema(),
                dataSource.getAdditionalParameters());
    }

    /** Writes the audit entry of a query; a failure here never fails the query. */
    void logQuery(Dataset dataset, String query, int rowCount, long executionTimeMs,
                  boolean success, String errorMessage) {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            String username = auth != null ? auth.getName() : "unknown";

            QueryLog queryLog = new QueryLog(dataset.getDataSource(), username, query);
            queryLog.setExecutionTime(executionTimeMs);
            if (success) {
                queryLog.markSuccess(executionTimeMs);
            } else {
                queryLog.markFailed(errorMessage, executionTimeMs);
            }
            queryLogRepository.save(queryLog);
        } catch (Exception e) {
            logger.warn("Failed to log query execution: {}", e.getMessage());
        }
    }

    /** Runs the query on an external database the backend connects to itself. */
    QueryResultDTO executeExternal(DataSource dataSource, String query, int limit, int offset,
                                   Dataset dataset, long startTime) {
        try {
            logger.debug("Executing query on external database: {}", dataSource.getExternalDatabaseName());
            String limitedQuery = QueryStatements.addLimit(query, limit, offset);
            List<Map<String, Object>> rows = directQueries.read(dataSource, limitedQuery);

            List<String> columns = new ArrayList<>();
            if (!rows.isEmpty()) {
                columns.addAll(rows.get(0).keySet());
            }
            boolean hasMore = limit > 0 && rows.size() == limit;
            long executionTime = System.currentTimeMillis() - startTime;
            logQuery(dataset, limitedQuery, rows.size(), executionTime, true, null);
            logger.info("External database query executed successfully. Rows: {}, Columns: {}, Time: {}ms",
                       rows.size(), columns.size(), executionTime);
            return new QueryResultDTO(columns, rows, rows.size(), (int) executionTime, limitedQuery, hasMore);
        } catch (Exception e) {
            long executionTime = System.currentTimeMillis() - startTime;
            logger.error("Error executing query on external database '{}': {}",
                        dataSource.getExternalDatabaseName(), e.getMessage(), e);
            logQuery(dataset, query, 0, executionTime, false, e.getMessage());
            throw new RuntimeException("External database query failed: " + e.getMessage(), e);
        }
    }

    /** Runs the query on every data source and merges the rows, tagging each with its source. */
    QueryResultDTO executeMultiSource(List<DataSource> dataSources, String query, Integer limit,
                                      int offset, Dataset dataset, long startTime) {
        logger.info("Executing query on {} data sources for dataset: {}", dataSources.size(), dataset.getName());

        List<Map<String, Object>> aggregatedRows = new ArrayList<>();
        List<String> mergedColumns = new ArrayList<>();
        int successfulQueries = 0;
        StringBuilder errorMessages = new StringBuilder();

        // The total limit is split across the sources; -1 means unlimited.
        int perDataSourceLimit = limit == null ? -1 : Math.max(1, limit / dataSources.size());
        int remainingLimit = limit == null ? -1 : limit;

        for (int i = 0; i < dataSources.size(); i++) {
            DataSource dataSource = dataSources.get(i);
            int currentLimit = (limit == null) ? -1
                    : (i == dataSources.size() - 1) ? remainingLimit : perDataSourceLimit;
            try {
                logger.debug("Executing query on datasource '{}' with limit {}", dataSource.getName(), currentLimit);
                long dsStartTime = System.currentTimeMillis();
                String limitedQuery = QueryStatements.addLimit(query, currentLimit, offset);
                List<Map<String, Object>> dsRows = dataSource.isExternalDatabase()
                        ? directQueries.read(dataSource, limitedQuery)
                        : monitored.query(createJdbcTemplate(dataSource), dataSource.getId(),
                                dataSource.getName(), limitedQuery);
                long dsExecutionTime = System.currentTimeMillis() - dsStartTime;

                if (!dsRows.isEmpty()) {
                    for (String column : dsRows.get(0).keySet()) {
                        if (!mergedColumns.contains(column)) {
                            mergedColumns.add(column);
                        }
                    }
                    for (Map<String, Object> row : dsRows) {
                        Map<String, Object> enhancedRow = new LinkedHashMap<>(row);
                        enhancedRow.put("_datasource_id", dataSource.getId());
                        enhancedRow.put("_datasource_name", dataSource.getName());
                        aggregatedRows.add(enhancedRow);
                    }
                }
                successfulQueries++;
                if (limit != null && remainingLimit > 0) {
                    remainingLimit -= dsRows.size();
                }
                logger.info("Successfully executed query on datasource '{}': {} rows, {}ms",
                           dataSource.getName(), dsRows.size(), dsExecutionTime);
                if (remainingLimit <= 0) {
                    break;
                }
            } catch (Exception e) {
                logger.error("Failed to execute query on datasource '{}': {}", dataSource.getName(), e.getMessage());
                errorMessages.append("DataSource '").append(dataSource.getName()).append("': ").append(e.getMessage()).append("; ");
                logQuery(dataset, query, 0, System.currentTimeMillis() - startTime, false,
                        "DataSource '" + dataSource.getName() + "': " + e.getMessage());
            }
        }

        if (successfulQueries == 0) {
            throw new RuntimeException("All datasource queries failed: " + errorMessages.toString());
        }
        if (!mergedColumns.contains("_datasource_id")) {
            mergedColumns.add("_datasource_id");
        }
        if (!mergedColumns.contains("_datasource_name")) {
            mergedColumns.add("_datasource_name");
        }
        for (Map<String, Object> row : aggregatedRows) {
            for (String column : mergedColumns) {
                if (!row.containsKey(column)) {
                    row.put(column, null);
                }
            }
        }

        long finalExecutionTime = System.currentTimeMillis() - startTime;
        logQuery(dataset, query, aggregatedRows.size(), finalExecutionTime, true,
                successfulQueries + "/" + dataSources.size() + " datasources succeeded");
        logger.info("Multi-datasource query completed: {} total rows from {}/{} datasources, {}ms total",
                   aggregatedRows.size(), successfulQueries, dataSources.size(), finalExecutionTime);

        boolean hasMore = limit != null && limit > 0 && aggregatedRows.size() >= limit && successfulQueries > 0;
        return new QueryResultDTO(
            mergedColumns,
            aggregatedRows,
            aggregatedRows.size(),
            (int) finalExecutionTime,
            query + " /* Multi-DS: " + successfulQueries + "/" + dataSources.size() + " succeeded */",
            hasMore
        );
    }
}
