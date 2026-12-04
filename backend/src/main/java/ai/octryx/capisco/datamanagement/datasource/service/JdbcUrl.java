package ai.octryx.capisco.datamanagement.datasource.service;

import java.util.Map;
import java.util.TreeMap;

/**
 * The JDBC URL of a data source, built in exactly one place so the connection pool keyed by it sees
 * one URL per source.
 */
public final class JdbcUrl {

    private JdbcUrl() {
    }

    /**
     * @param useCustomUrl when set, {@code customUrl} is taken as it stands -
     *                     an administrator who spells out a URL means it
     */
    public static String of(boolean useCustomUrl, String customUrl, String driverClass,
                            String host, Integer port, String database, String schema,
                            Map<String, String> additionalParameters) {
        if (useCustomUrl && customUrl != null && !customUrl.isBlank()) {
            return customUrl;
        }
        String driver = driverClass == null ? "postgresql" : driverClass.toLowerCase();
        String effectiveHost = host == null ? "localhost" : host;
        int effectivePort = port == null ? defaultPort(driver) : port;
        String db = database == null ? "" : database;
        boolean hasSchema = schema != null && !schema.isEmpty();

        String url;
        if (driver.contains("trino")) {
            // Trino: database is the catalogue, schema a second path segment.
            url = "jdbc:trino://" + effectiveHost + ":" + effectivePort + "/" + db;
            if (hasSchema) {
                url += "/" + schema;
            }
        } else if (driver.contains("clickhouse")) {
            // ClickHouse: the "database" is the database; there are no schemas.
            // TLS and the CA come as additional parameters (ssl, sslmode,
            // sslrootcert) appended below - they belong to the environment.
            url = "jdbc:clickhouse://" + effectiveHost + ":" + effectivePort + "/" + db;
        } else if (driver.contains("mysql") || driver.contains("mariadb")) {
            url = "jdbc:" + (driver.contains("mariadb") ? "mariadb" : "mysql")
                    + "://" + effectiveHost + ":" + effectivePort + "/" + db;
            if (hasSchema) {
                url += "/" + schema;
            }
        } else if (driver.contains("sqlserver")) {
            url = "jdbc:sqlserver://" + effectiveHost + ":" + effectivePort + ";databaseName=" + db;
            if (hasSchema) {
                url += ";schema=" + schema;
            }
        } else if (driver.contains("oracle")) {
            // Oracle takes no schema in the URL - it is the user's own.
            url = "jdbc:oracle:thin:@" + effectiveHost + ":" + effectivePort + ":" + db;
        } else if (driver.contains("postgresql")) {
            url = "jdbc:postgresql://" + effectiveHost + ":" + effectivePort + "/" + db;
            if (hasSchema) {
                url += "?currentSchema=" + schema;
            }
        } else {
            url = "jdbc:generic://" + effectiveHost + ":" + effectivePort + "/" + db;
        }

        if (additionalParameters != null && !additionalParameters.isEmpty()) {
            // Sorted, so the same data source always produces the same string.
            for (Map.Entry<String, String> e : new TreeMap<>(additionalParameters).entrySet()) {
                url += (url.contains("?") ? '&' : '?') + e.getKey() + "=" + e.getValue();
            }
        }
        return url;
    }

    private static int defaultPort(String driver) {
        if (driver.contains("mysql") || driver.contains("mariadb")) {
            return 3306;
        }
        if (driver.contains("sqlserver")) {
            return 1433;
        }
        if (driver.contains("oracle")) {
            return 1521;
        }
        if (driver.contains("trino")) {
            return 8080;
        }
        if (driver.contains("clickhouse")) {
            return 8123; // HTTP; with TLS it is 8443, set as the port
        }
        return 5432;
    }
}
