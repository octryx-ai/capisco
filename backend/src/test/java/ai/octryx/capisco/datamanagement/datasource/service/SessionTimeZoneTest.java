package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

/** Page SQL runs in the configured session time zone, not in the zone of the server process. */
class SessionTimeZoneTest {

    private static int offsetHours(String zone) {
        var pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        if (zone != null) ReflectionTestUtils.setField(pools, "sessionTimeZone", zone);
        String url = "jdbc:h2:mem:tz" + UUID.randomUUID() + ";DB_CLOSE_DELAY=-1";
        DataSource ds = new DataSource();
        ds.setId(9201L);
        ds.setName("tz");
        ds.setDriverClass("org.h2.Driver");
        ds.setUseCustomUrl(true);
        ds.setConnectionUrl(url);
        try {
            var jdbc = new JdbcTemplate(pools.forReading(ds, url, "sa", ""));
            return jdbc.queryForObject("SELECT EXTRACT(TIMEZONE_HOUR FROM CURRENT_TIMESTAMP)", Integer.class);
        } finally {
            pools.purge();
        }
    }

    @Test
    void connectionsUseTheConfiguredZone() {
        assertEquals(9, offsetHours("Asia/Tokyo"));
        assertEquals(0, offsetHours(null), "UTC by default");
    }

    @Test
    void theStatementFitsTheEngine() {
        assertEquals("SET TIME ZONE 'UTC'", SessionTimeZone.initSql("org.postgresql.Driver", "jdbc:postgresql://db/x", "UTC"));
        assertEquals("SET time_zone = '+00:00'", SessionTimeZone.initSql("com.mysql.cj.jdbc.Driver", "jdbc:mysql://db/x", "UTC"));
        assertEquals("SET time_zone = 'Europe/Paris'", SessionTimeZone.initSql(null, "jdbc:mariadb://db/x", "Europe/Paris"));
        assertNull(SessionTimeZone.initSql("com.clickhouse.jdbc.ClickHouseDriver", "jdbc:clickhouse://db", "UTC"));
        assertNull(SessionTimeZone.initSql("org.postgresql.Driver", "jdbc:postgresql://db/x", "jvm"));
        assertNull(SessionTimeZone.initSql("org.postgresql.Driver", "jdbc:postgresql://db/x", "UTC'; DROP TABLE x; --"),
                "only a valid zone id reaches the statement");
    }
}
