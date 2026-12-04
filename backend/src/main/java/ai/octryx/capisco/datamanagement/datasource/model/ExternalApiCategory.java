package ai.octryx.capisco.datamanagement.datasource.model;

/**
 * Category for EXTERNAL_DATABASE datasources indicating the API semantics.
 * SQL: SQL-like query endpoints
 * KEY_VALUE: key-value style (e.g., Redis, DynamoDB) operations
 */
public enum ExternalApiCategory {
    SQL,
    KEY_VALUE
}

