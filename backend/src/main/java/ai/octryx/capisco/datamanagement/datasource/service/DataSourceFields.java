package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.dto.DataSourceDTO;
import ai.octryx.capisco.datamanagement.datasource.model.AuthType;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.DataSourceType;
import ai.octryx.capisco.tenant.property.PropertyRepository;

import java.util.HashMap;

/** Validates a data source DTO and copies its fields onto the entity, per source type. */
final class DataSourceFields {
    private DataSourceFields() {
    }

    /** Required fields per source type. */
    static void validate(DataSourceDTO dto) {
        if (dto.getSourceType() == DataSourceType.DATABASE) {
            // Validate DATABASE specific fields
            if (dto.getDriverClass() == null || dto.getDriverClass().trim().isEmpty()) {
                throw new IllegalArgumentException("Driver class is required for database connections");
            }
            if (dto.isUseCustomUrl()) {
                // The custom URL names host, port and database, and may be a ${VAR} reference.
                if (dto.getConnectionUrl() == null || dto.getConnectionUrl().isBlank()) {
                    throw new IllegalArgumentException("Connection URL is required when a custom URL is used");
                }
                return;
            }
            if (dto.getHost() == null || dto.getHost().trim().isEmpty()) {
                throw new IllegalArgumentException("Host is required for database connections");
            }
            if (dto.getPort() == null) {
                throw new IllegalArgumentException("Port is required for database connections");
            }
            if (dto.getDatabase() == null || dto.getDatabase().trim().isEmpty()) {
                throw new IllegalArgumentException("Database name is required for database connections");
            }
        } else if (dto.getSourceType() == DataSourceType.EXTERNAL_DATABASE) {
            // Validate EXTERNAL_DATABASE specific fields
            if (dto.getBaseUrl() == null || dto.getBaseUrl().trim().isEmpty()) {
                throw new IllegalArgumentException("Base URL is required for external database connections");
            }
            if (dto.getAuthType() == null) {
                throw new IllegalArgumentException("Authentication type is required for external database connections");
            }
            if (dto.getExternalDatabaseName() == null || dto.getExternalDatabaseName().trim().isEmpty()) {
                throw new IllegalArgumentException("External database name is required for external database connections");
            }

            // Validate authentication fields based on auth type
            switch (dto.getAuthType()) {
                case API_KEY:
                case BEARER_TOKEN:
                    if (dto.getApiKey() == null || dto.getApiKey().trim().isEmpty()) {
                        throw new IllegalArgumentException("API key is required for " + dto.getAuthType() + " authentication");
                    }
                    break;
                case OAUTH2:
                    if (dto.getApiKey() == null || dto.getApiKey().trim().isEmpty()) {
                        throw new IllegalArgumentException("API key is required for OAuth2 authentication");
                    }
                    if (dto.getApiSecret() == null || dto.getApiSecret().trim().isEmpty()) {
                        throw new IllegalArgumentException("API secret is required for OAuth2 authentication");
                    }
                    break;
                case BASIC_AUTH:
                    if (dto.getUsername() == null || dto.getUsername().trim().isEmpty()) {
                        throw new IllegalArgumentException("Username is required for Basic Auth authentication");
                    }
                    if (dto.getPassword() == null || dto.getPassword().trim().isEmpty()) {
                        throw new IllegalArgumentException("Password is required for Basic Auth authentication");
                    }
                    break;
            }
        } else if (dto.getSourceType() == DataSourceType.REDIS) {
            if (dto.getHost() == null || dto.getHost().trim().isEmpty()) {
                throw new IllegalArgumentException("Host is required for Redis connections");
            }
            if (dto.getPort() == null) {
                throw new IllegalArgumentException("Port is required for Redis connections");
            }
        } else if (dto.getSourceType() == DataSourceType.DYNAMODB) {
            // An endpoint override, a region or a cloud account (without keys the default chain applies).
            boolean hasEndpoint = dto.getHost() != null && !dto.getHost().trim().isEmpty();
            boolean hasRegion = dto.getAdditionalParameters() != null
                    && dto.getAdditionalParameters().get("region") != null
                    && !dto.getAdditionalParameters().get("region").trim().isEmpty();
            boolean hasCloudAccount = dto.getAdditionalParameters() != null
                    && dto.getAdditionalParameters().get("cloudAccountId") != null
                    && !dto.getAdditionalParameters().get("cloudAccountId").trim().isEmpty();
            if (!hasEndpoint && !hasRegion && !hasCloudAccount) {
                throw new IllegalArgumentException(
                        "DynamoDB needs an endpoint host, a region or a cloud account");
            }
        } else if (dto.getSourceType() == DataSourceType.SQS) {
            // The queue URL already carries region and account assignment in itself
            boolean hasQueueUrl = dto.getAdditionalParameters() != null
                    && dto.getAdditionalParameters().get("queueUrl") != null
                    && !dto.getAdditionalParameters().get("queueUrl").trim().isEmpty();
            if (!hasQueueUrl) {
                throw new IllegalArgumentException("SQS needs additionalParameters.queueUrl");
            }
        }
    }

    /** Stores the secrets the DTO carries; an empty value keeps the stored one. */
    static void applyCredentials(DataSource dataSource, DataSourceDTO dto) {
        boolean hasPassword = dto.getPassword() != null && !dto.getPassword().isEmpty();
        if (dto.getSourceType() == DataSourceType.EXTERNAL_DATABASE) {
            if (dto.getApiKey() != null && !dto.getApiKey().isEmpty()) {
                dataSource.setApiKey(dto.getApiKey());
            }
            if (dto.getApiSecret() != null && !dto.getApiSecret().isEmpty()) {
                dataSource.setApiSecret(dto.getApiSecret());
            }
            if (dto.getAuthType() == AuthType.BASIC_AUTH && hasPassword) {
                dataSource.setPassword(dto.getPassword());
            }
        } else if ((dto.getSourceType() == DataSourceType.DATABASE
                || dto.getSourceType() == DataSourceType.REDIS
                || dto.getSourceType() == DataSourceType.DYNAMODB
                || dto.getSourceType() == DataSourceType.SQS) && hasPassword) {
            dataSource.setPassword(dto.getPassword());
        }
    }

    /** Copies every DTO field except the password onto the entity. */
    static void apply(DataSource dataSource, DataSourceDTO dto, PropertyRepository tenantProperties) {
        dataSource.setName(dto.getName());
        dataSource.setSourceType(dto.getSourceType());

        // The tenant column belongs to the source, not the connection mode; empty becomes null.
        String tenantColumn = dto.getTenantColumn() != null ? dto.getTenantColumn().trim() : null;
        dataSource.setTenantColumn(tenantColumn != null && !tenantColumn.isEmpty()
                ? tenantColumn : null);
        String userColumn = dto.getUserColumn() != null ? dto.getUserColumn().trim() : null;
        dataSource.setUserColumn(userColumn != null && !userColumn.isEmpty() ? userColumn : null);
        // Only when sent: a form without the field must not wipe the key kind; empty clears it.
        if (dto.getTenantKeyKind() != null) {
            String tenantKeyKind = dto.getTenantKeyKind().trim();
            String keyProperty = dto.getTenantKeyProperty() != null ? dto.getTenantKeyProperty().trim() : "";
            ai.octryx.capisco.tenant.TenantKeyKind.check(tenantKeyKind, keyProperty,
                    tenantProperties != null ? tenantProperties::existsByKey : null);
            boolean property = ai.octryx.capisco.tenant.TenantKeyKind.PROPERTY_NAME.equals(tenantKeyKind);
            dataSource.setTenantKeyKind(tenantKeyKind.isEmpty() ? null : tenantKeyKind);
            dataSource.setTenantKeyProperty(property ? keyProperty : null);
        }
        dataSource.setLocalOnly(dto.isLocalOnly());
        String tokenFile = dto.getTokenFile() != null ? dto.getTokenFile().trim() : null;
        dataSource.setTokenFile(tokenFile != null && !tokenFile.isEmpty() ? tokenFile : null);
        dataSource.setImpersonateUser(dto.isImpersonateUser());

        if (dto.getSourceType() == DataSourceType.DATABASE) {
            // Set DATABASE specific fields
            dataSource.setDriverClass(dto.getDriverClass());
            dataSource.setHost(dto.getHost());
            dataSource.setConnectionMode(DataSource.DIRECT);
            dataSource.setPort(dto.getPort());
            dataSource.setDatabase(dto.getDatabase());
            dataSource.setSchema(dto.getSchema());
            dataSource.setUsername(dto.getUsername());
            dataSource.setUseCustomUrl(dto.isUseCustomUrl());

            if (dto.isUseCustomUrl()) {
                dataSource.setConnectionUrl(dto.getConnectionUrl());
            }

            dataSource.setAdditionalParameters(dto.getAdditionalParameters());

            // Clear external database fields
            dataSource.setBaseUrl(null);
            dataSource.setAuthType(null);
            dataSource.setExternalDatabaseName(null);
            dataSource.setExternalApiCategory(null);
        } else if (dto.getSourceType() == DataSourceType.EXTERNAL_DATABASE) {
            // Set EXTERNAL_DATABASE specific fields
            dataSource.setBaseUrl(dto.getBaseUrl());
            dataSource.setAuthType(dto.getAuthType());
            dataSource.setExternalDatabaseName(dto.getExternalDatabaseName());
            dataSource.setExternalApiCategory(dto.getExternalApiCategory());

            // For Basic Auth, use the username field
            if (dto.getAuthType() == AuthType.BASIC_AUTH) {
                dataSource.setUsername(dto.getUsername());
            }

            // The backend connects itself - keep connection data including credentials
            if (dto.getConnectionMode() != null && !DataSource.DIRECT.equalsIgnoreCase(dto.getConnectionMode())) {
                throw new IllegalArgumentException("Unsupported connection mode: " + dto.getConnectionMode());
            }
            dataSource.setConnectionMode(DataSource.DIRECT);
            dataSource.setHost(dto.getHost());
            dataSource.setPort(dto.getPort());
            dataSource.setDatabase(dto.getDatabase());
            dataSource.setUsername(dto.getUsername());
            if (dto.getPassword() != null && !dto.getPassword().isBlank()) {
                dataSource.setPassword(dto.getPassword());
            }
            dataSource.setDriverClass(dto.getDriverClass());
            dataSource.setSchema(dto.getSchema());
            dataSource.setConnectionUrl(dto.getConnectionUrl());
            dataSource.setUseCustomUrl(false);
            dataSource.setAdditionalParameters(new HashMap<>());
        } else if (dto.getSourceType() == DataSourceType.REDIS
                || dto.getSourceType() == DataSourceType.DYNAMODB) {
            // REDIS: host, port, database index; DYNAMODB: optional endpoint, access/secret key, region.
            dataSource.setHost(dto.getHost());
            dataSource.setPort(dto.getPort());
            dataSource.setDatabase(dto.getDatabase());
            dataSource.setUsername(dto.getUsername());
            dataSource.setAdditionalParameters(dto.getAdditionalParameters() != null
                    ? dto.getAdditionalParameters() : new HashMap<>());

            // JDBC and external fields have no meaning here
            dataSource.setDriverClass(null);
            dataSource.setSchema(null);
            dataSource.setConnectionUrl(null);
            dataSource.setUseCustomUrl(false);
            dataSource.setBaseUrl(null);
            dataSource.setAuthType(null);
            dataSource.setExternalDatabaseName(null);
            dataSource.setExternalApiCategory(null);
        }
    }
}
