package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.environment.EnvironmentVariableService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;

/**
 * Audit finding 3b on real engines (opt-in, disposable local containers): the reading pools of
 * {@link PooledDataSourceProvider} cannot write, whatever statement reaches them.
 */
class ReadOnlyEnginesTest {

    private static final String ATTACK =
            "SELECT 1 AS \"a'\"; UPDATE sec1_users SET role='ADMIN' WHERE name='me'; SELECT 1 AS \"'\"";

    private static DataSource source(long id, String driver, String url, String user, String password) {
        DataSource ds = new DataSource();
        ds.setId(id);
        ds.setName("sec1-" + id);
        ds.setDriverClass(driver);
        ds.setUseCustomUrl(true);
        ds.setConnectionUrl(url);
        ds.setUsername(user);
        ds.setPassword(password);
        return ds;
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "CAPISCO_SEC1_PG_URL", matches = "jdbc:postgresql://127\\.0\\.0\\.1:\\d+/sec1")
    void postgresReadingPoolCannotWrite() {
        String url = System.getenv("CAPISCO_SEC1_PG_URL");
        String user = System.getenv("CAPISCO_SEC1_PG_USER");
        String password = System.getenv("CAPISCO_SEC1_PG_PASSWORD");
        JdbcTemplate raw = new JdbcTemplate(new DriverManagerDataSource(url, user, password));
        raw.execute("DROP TABLE IF EXISTS sec1_users; DROP TABLE IF EXISTS sec1_stolen");
        raw.execute("CREATE TABLE sec1_users (name text, role text)");
        raw.update("INSERT INTO sec1_users VALUES ('me', 'USER')");

        // red: the audit's statement commits on a plain connection
        raw.execute(ATTACK);
        assertEquals("ADMIN", raw.queryForObject("SELECT role FROM sec1_users", String.class));
        raw.update("UPDATE sec1_users SET role = 'USER'");

        PooledDataSourceProvider pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        try {
            JdbcTemplate reading = new JdbcTemplate(pools.forReading(
                    source(9101L, "org.postgresql.Driver", url, user, password), url, user, password));
            assertThrows(Exception.class, () -> reading.execute(ATTACK));
            assertThrows(Exception.class, () -> reading.execute("SELECT * INTO TABLE sec1_stolen FROM sec1_users"));
            // a session setting from one read does not open the next one
            reading.queryForList("SELECT set_config('default_transaction_read_only', 'off', false)");
            assertThrows(Exception.class, () -> reading.execute("UPDATE sec1_users SET role = 'ADMIN'"));
            assertEquals(1, reading.queryForObject("SELECT count(*) FROM sec1_users", Integer.class));
            assertEquals("USER", raw.queryForObject("SELECT role FROM sec1_users", String.class));
        } finally {
            pools.purge();
            raw.execute("DROP TABLE IF EXISTS sec1_users; DROP TABLE IF EXISTS sec1_stolen");
        }
    }

    @Test
    @EnabledIfEnvironmentVariable(named = "CAPISCO_SEC1_CH_URL", matches = "jdbc:clickhouse://127\\.0\\.0\\.1:\\d+/default")
    void clickHouseReadingPoolCannotWrite() {
        String url = System.getenv("CAPISCO_SEC1_CH_URL");
        String user = System.getenv("CAPISCO_SEC1_CH_USER");
        String password = System.getenv("CAPISCO_SEC1_CH_PASSWORD");
        String driver = "com.clickhouse.jdbc.ClickHouseDriver";
        DriverManagerDataSource plain = new DriverManagerDataSource(url, user, password);
        plain.setDriverClassName(driver);
        JdbcTemplate raw = new JdbcTemplate(plain);
        raw.execute("DROP TABLE IF EXISTS sec1_t");
        raw.execute("CREATE TABLE sec1_t (x UInt8) ENGINE = Memory");
        PooledDataSourceProvider pools = new PooledDataSourceProvider(new EnvironmentVariableService(null));
        try {
            JdbcTemplate reading = new JdbcTemplate(pools.forReading(source(9102L, driver, url, user, password), url, user, password));
            reading.setMaxRows(10);   // the driver sends max_result_rows with the query: readonly=2 must allow it
            assertThrows(Exception.class, () -> reading.update("INSERT INTO sec1_t VALUES (1)"));
            assertThrows(Exception.class, () -> reading.execute("DROP TABLE sec1_t"));
            assertEquals(0L, ((Number) reading.queryForObject("SELECT count() FROM sec1_t", Object.class)).longValue());
        } finally {
            pools.purge();
            raw.execute("DROP TABLE IF EXISTS sec1_t");
        }
    }
}
