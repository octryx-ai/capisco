package ai.octryx.capisco.connector;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertEquals;

/**
 * The connector table was created on first use, possibly inside a staging export's read-only transaction seconds
 * after startup. It is now created while the application starts, before readiness is reported.
 */
class ConnectorTableStartupTest {

    @Test
    @DisplayName("Startup creates the connector table; a broken database only logs")
    void createdAtStartup() {
        JdbcTemplate jdbc = new JdbcTemplate(new DriverManagerDataSource(
                "jdbc:h2:mem:connector-startup-" + System.nanoTime() + ";MODE=PostgreSQL;DB_CLOSE_DELAY=-1", "sa", ""));
        new ConnectorDefinitionStore(jdbc).createTable();
        assertEquals(0, jdbc.queryForObject("SELECT count(*) FROM connector_definition", Integer.class));

        JdbcTemplate broken = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:closed;IFEXISTS=TRUE", "sa", ""));
        assertDoesNotThrow(() -> new ConnectorDefinitionStore(broken).createTable());
    }
}
