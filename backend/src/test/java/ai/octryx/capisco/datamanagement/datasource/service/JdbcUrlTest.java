package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.LinkedHashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** One data source, one URL - the property that the connection pool depends on. */
class JdbcUrlTest {

    private static String postgres(String schema) {
        return JdbcUrl.of(false, null, "org.postgresql.Driver",
                "db.example.internal", 5432, "appdb", schema, null);
    }

    @Test
    @DisplayName("PostgreSQL carries its schema as currentSchema - the difference that caused this")
    void postgresSchema() {
        assertEquals("jdbc:postgresql://db.example.internal:5432/appdb?currentSchema=sales",
                postgres("sales"));
        assertEquals("jdbc:postgresql://db.example.internal:5432/appdb", postgres(null));
        assertEquals("jdbc:postgresql://db.example.internal:5432/appdb", postgres(""));
    }

    @Test
    @DisplayName("The same data source gives the same string, every time")
    void stable() {
        assertEquals(postgres("sales"), postgres("sales"));
    }

    @Test
    @DisplayName("Additional parameters are ordered, so a map's iteration cannot change the key")
    void parametersAreOrdered() {
        // A HashMap iterates in an order that depends on the keys' hashes, which
        // is stable within a JVM run and not across one. That would bring the
        // whole problem back through a side door: same source, different URL,
        // pool rebuilt.
        Map<String, String> one = new LinkedHashMap<>();
        one.put("ssl", "true");
        one.put("ApplicationName", "Capisco");
        Map<String, String> other = new LinkedHashMap<>();
        other.put("ApplicationName", "Capisco");
        other.put("ssl", "true");

        String a = JdbcUrl.of(false, null, "org.postgresql.Driver", "h", 5432, "db", "s", one);
        String b = JdbcUrl.of(false, null, "org.postgresql.Driver", "h", 5432, "db", "s", other);
        assertEquals(a, b);
        assertTrue(a.contains("?currentSchema=s&ApplicationName=Capisco&ssl=true"), a);
    }

    @Test
    @DisplayName("A custom URL is taken as it stands")
    void customUrlWins() {
        assertEquals("jdbc:postgresql://elsewhere/db?sslmode=require",
                JdbcUrl.of(true, "jdbc:postgresql://elsewhere/db?sslmode=require",
                        "org.postgresql.Driver", "ignored", 5432, "ignored", "ignored", null));
        // Marked custom but empty: fall back rather than build "null".
        assertEquals("jdbc:postgresql://h:5432/db",
                JdbcUrl.of(true, "  ", "org.postgresql.Driver", "h", 5432, "db", null, null));
    }

    @Test
    @DisplayName("Every dialect keeps the shape its driver expects")
    void dialects() {
        assertEquals("jdbc:mysql://h:3306/db/s",
                JdbcUrl.of(false, null, "com.mysql.cj.jdbc.Driver", "h", null, "db", "s", null));
        assertEquals("jdbc:sqlserver://h:1433;databaseName=db;schema=s",
                JdbcUrl.of(false, null, "com.microsoft.sqlserver.jdbc.SQLServerDriver",
                        "h", null, "db", "s", null));
        // Oracle takes no schema in the URL - it is the connecting user's own.
        assertEquals("jdbc:oracle:thin:@h:1521:db",
                JdbcUrl.of(false, null, "oracle.jdbc.OracleDriver", "h", null, "db", "s", null));
        assertEquals("jdbc:trino://h:8080/cat/s",
                JdbcUrl.of(false, null, "io.trino.jdbc.TrinoDriver", "h", null, "cat", "s", null));
    }

    @Test
    @DisplayName("Missing host and port do not become the string 'null'")
    void defaults() {
        assertEquals("jdbc:postgresql://localhost:5432/db",
                JdbcUrl.of(false, null, null, null, null, "db", null, null));
    }

    @org.junit.jupiter.api.Test
    @org.junit.jupiter.api.DisplayName("ClickHouse over TLS: host, port, database and the TLS parameters, sorted")
    void clickhouseWithTls() {
        String url = JdbcUrl.of(false, null, "com.clickhouse.jdbc.ClickHouseDriver",
                "clickhouse.example.internal", 8443, "analytics", "ignored",
                java.util.Map.of("ssl", "true", "sslmode", "STRICT", "sslrootcert", "/etc/clickhouse-ca/ca.crt"));
        org.junit.jupiter.api.Assertions.assertEquals(
                "jdbc:clickhouse://clickhouse.example.internal:8443/analytics"
                        + "?ssl=true&sslmode=STRICT&sslrootcert=/etc/clickhouse-ca/ca.crt", url);
        org.junit.jupiter.api.Assertions.assertEquals("jdbc:clickhouse://localhost:8123/analytics",
                JdbcUrl.of(false, null, "com.clickhouse.jdbc.ClickHouseDriver", null, null, "analytics", null, null));
    }
}
