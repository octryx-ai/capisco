package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.dto.DataSourceDTO;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.sql.Connection;
import java.sql.SQLException;
import java.util.HashMap;
import java.util.Map;
import java.util.function.BiConsumer;

/** Connection tests for new and stored data sources of every type. */
class DataSourceConnectionTester {
    private static final Logger logger = LoggerFactory.getLogger(DataSourceService.class);

    private final DataSourceRepository dataSourceRepository;
    private final KeyValueService keyValueService;
    private final QueueService queueService;
    private final EnvironmentVariableService variables;
    private final BiConsumer<DataSource, DataSourceDTO> fill;

    DataSourceConnectionTester(DataSourceRepository dataSourceRepository, KeyValueService keyValueService,
                               QueueService queueService, EnvironmentVariableService variables,
                               BiConsumer<DataSource, DataSourceDTO> fill) {
        this.dataSourceRepository = dataSourceRepository;
        this.keyValueService = keyValueService;
        this.queueService = queueService;
        this.variables = variables;
        this.fill = fill;
    }

    static boolean isKeyValueType(DataSourceType type) {
        return type == DataSourceType.REDIS || type == DataSourceType.DYNAMODB;
    }

    static boolean isQueueType(DataSourceType type) {
        return type == DataSourceType.SQS;
    }

    /** The URL this data source connects with. Delegates to {@link JdbcUrl}. */
    static String buildConnectionUrl(DataSourceDTO dto) {
        return JdbcUrl.of(dto.isUseCustomUrl(), dto.getConnectionUrl(), dto.getDriverClass(),
                dto.getHost(), dto.getPort(), dto.getDatabase(), dto.getSchema(),
                dto.getAdditionalParameters());
    }

    /** Tests the connection described by the DTO. */
    Map<String, Object> testConnection(DataSourceDTO dto) {
        // Key-value sources: ping over the KeyValueService (transient entity)
        if (isKeyValueType(dto.getSourceType()) || isQueueType(dto.getSourceType())) {
            DataSource tmp = new DataSource();
            fill.accept(tmp, dto);
            tmp.setPassword(dto.getPassword());
            return isQueueType(dto.getSourceType())
                    ? queueService.pingDataSource(tmp)
                    : keyValueService.pingDataSource(tmp);
        }

        Map<String, Object> result = new HashMap<>();
        result.put("success", false);

        // Both the custom and the composed address may contain ${NAME}; resolved here, not on saving.
        String connectionUrl = variables.resolve(
                dto.isUseCustomUrl() ? dto.getConnectionUrl() : buildConnectionUrl(dto));

        // Attempt to load the driver
        try {
            Class.forName(dto.getDriverClass());
        } catch (ClassNotFoundException e) {
            logger.error("Database driver not found: {}", dto.getDriverClass(), e);
            result.put("message", "Database driver not found: " + dto.getDriverClass());
            return result;
        }

        // Trino without TLS demands an empty password; every other driver needs one.
        boolean isTrino = dto.getDriverClass().toLowerCase().contains("trino");
        if (!isTrino && (dto.getPassword() == null || dto.getPassword().isEmpty())) {
            logger.error("Password is empty or null for connection test");
            result.put("message", "Database connection failed: Password cannot be empty");
            return result;
        }

        logger.debug("Testing connection to {} with username: {}, password provided: {} (length: {})",
                    connectionUrl, dto.getUsername(),
                    (dto.getPassword() != null),
                    (dto.getPassword() != null ? dto.getPassword().length() : 0));

        // Attempt to connect
        String effectivePassword = isTrino && (dto.getPassword() == null || dto.getPassword().isEmpty())
                ? null : dto.getPassword();
        DataSource probe = new DataSource();
        probe.setDriverClass(dto.getDriverClass());
        probe.setTokenFile(dto.getTokenFile());
        try (Connection connection = TrinoAccess.open(probe, variables::resolve,
                variables.resolve(connectionUrl), variables.resolve(dto.getUsername()),
                variables.resolve(effectivePassword))) {
            // Success only once the server has really answered. Some drivers (ClickHouse over HTTP)
            // open a connection without talking to the server; the first round trip is the version
            // query below.
            String product = connection.getMetaData().getDatabaseProductName();
            String version = connection.getMetaData().getDatabaseProductVersion();
            result.put("databaseProductName", product);
            result.put("databaseProductVersion", version);
            result.put("success", true);
            result.put("message", "Connection successful");
            logger.info("Database connection successful to {}", connectionUrl);
        } catch (SQLException e) {
            logger.error("Database connection failed: {}", e.getMessage(), e);
            result.put("success", false);
            result.put("message", "Database connection failed: " + withCause(e));
        }

        return result;
    }

    /** Tests a stored data source, with the given password or the stored one. */
    Map<String, Object> testExistingConnection(Long id, String password) {
        DataSource dataSource = dataSourceRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("DataSource not found with id: " + id));

        // Handle external database connections
        if (dataSource.isExternalDatabase()) {
            return testExternalDatabaseConnection(dataSource);
        }

        // Key-value sources (REDIS/DYNAMODB): ping with the stored credentials
        if (isKeyValueType(dataSource.getSourceType())) {
            return keyValueService.pingDataSource(dataSource);
        }
        // Queue sources (SQS): read the queue attributes
        if (isQueueType(dataSource.getSourceType())) {
            return queueService.pingDataSource(dataSource);
        }

        DataSourceDTO dto = new DataSourceDTO(dataSource);

        // If password is provided, use it directly
        if (password != null && !password.isEmpty()) {
            logger.debug("Using provided password for connection test");
            dto.setPassword(password);
        }
        // Otherwise use the stored password - already decrypted by the JPA converter
        else if (dataSource.getPassword() != null) {
            // The password is automatically decrypted by the JPA converter when accessed
            String decryptedPassword = dataSource.getPassword();
            logger.debug("Using stored password for connection test (length: {})",
                        decryptedPassword != null ? decryptedPassword.length() : 0);

            if (decryptedPassword == null || decryptedPassword.isEmpty()) {
                logger.error("Stored password is empty for datasource id: {}", id);
                Map<String, Object> result = new HashMap<>();
                result.put("success", false);
                result.put("message", "Stored database password is empty");
                return result;
            }

            dto.setPassword(decryptedPassword);
        } else if (dataSource.getDriverClass() != null
                && dataSource.getDriverClass().toLowerCase().contains("trino")) {
            // Trino without TLS: no password is the normal case (user only)
            logger.debug("Trino datasource {} without password - proceeding", id);
        } else {
            logger.warn("No password available for connection test for datasource id: {}", id);
            Map<String, Object> result = new HashMap<>();
            result.put("success", false);
            result.put("message", "No password available for this data source");
            return result;
        }

        // Proceed with connection test
        return testConnection(dto);
    }

    /** External databases only get a basic validation of the endpoint. */
    Map<String, Object> testExternalDatabaseConnection(DataSource dataSource) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);

        if (!dataSource.isExternalDatabase()) {
            result.put("message", "DataSource is not an external database source");
            return result;
        }

        logger.info("Testing external database connection for: {} ({})",
                    dataSource.getName(), dataSource.getExternalDatabaseName());

        try {
            // External databases: a basic validation of the endpoint
            if (dataSource.getBaseUrl() != null && dataSource.getBaseUrl().startsWith("http")) {
                result.put("success", true);
                result.put("message", "External database connection validation passed");
                result.put("databaseType", dataSource.getExternalDatabaseName());
                result.put("baseUrl", dataSource.getBaseUrl());
                logger.info("External database connection validation passed for: {} ({})",
                    dataSource.getName(), dataSource.getExternalDatabaseName());
                return result;
            }

            result.put("message", "Invalid base URL for external database: " + dataSource.getExternalDatabaseName());
            logger.warn("Invalid base URL for external database: {}", dataSource.getExternalDatabaseName());
            return result;
        } catch (Exception e) {
            result.put("message", "External database connection test failed: " + e.getMessage());
            logger.error("External database connection test failed for {}: {}",
                        dataSource.getName(), e.getMessage());
            return result;
        }
    }

    /** The message plus its innermost cause; drivers wrap the real reason in a generic message. */
    static String withCause(Throwable e) {
        Throwable root = e;
        while (root.getCause() != null && root.getCause() != root) {
            root = root.getCause();
        }
        String top = String.valueOf(e.getMessage());
        if (root == e || root.getMessage() == null || top.contains(root.getMessage())) {
            return top;
        }
        String reason = root.getMessage();
        if (reason.length() > 300) {
            reason = reason.substring(0, 300) + "...";
        }
        return top + " (" + root.getClass().getSimpleName() + ": " + reason + ")";
    }
}
