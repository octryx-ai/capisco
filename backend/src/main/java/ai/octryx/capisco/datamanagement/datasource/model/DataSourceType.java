package ai.octryx.capisco.datamanagement.datasource.model;

/**
 * Enumeration for different types of data sources supported by the application. This enum
 * distinguishes between traditional database connections via JDBC and external API-based data
 * sources that communicate over HTTP/REST.
 */
public enum DataSourceType {
    
    /**
     * Traditional database connections using JDBC drivers.
     * Supports: MySQL, PostgreSQL, Oracle, SQL Server, DB2, H2, etc.
     * Uses: host, port, database, username, password, driverClass
     */
    DATABASE,
    
    /**
     * External database sources the backend connects to directly
     * (JDBC, Scylla/Cassandra, Redis key-value), addressed by externalDatabaseName.
     * Uses: host, port, database, username, password, driverClass, externalDatabaseName
     */
    EXTERNAL_DATABASE,

    /**
     * Redis key-value store, direct connection (Jedis). Uses: host, port, password (encrypted like
     * JDBC), database (= Index, optional).
     */
    REDIS,

    /** Amazon DynamoDB, direct connection (AWS SDK v2). */
    DYNAMODB,

    /** Amazon SQS queue (AWS SDK v2). Same credential chain as DYNAMODB. */
    SQS
}