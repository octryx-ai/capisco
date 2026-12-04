package ai.octryx.capisco.datamanagement.dataset.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.sql.Connection;
import java.sql.DriverManager;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** Audit finding 3: a workflow read runs on a guarded connection, so a write hidden in it is never committed. */
class ReadOnlyStatementTest {

    @Test
    @DisplayName("A write sent down the read path is rolled back; the same statement on the plain path commits")
    void theReadPathCannotWrite() throws Exception {
        String url = "jdbc:h2:mem:readpath_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1";
        JdbcTemplate h2 = new JdbcTemplate(new DriverManagerDataSource(url, "sa", ""));
        h2.execute("CREATE TABLE users (name VARCHAR(10), role VARCHAR(10))");
        h2.execute("INSERT INTO users VALUES ('me', 'USER')");
        MetadataJdbc jdbc = new MetadataJdbc(null) {
            @Override
            Connection connect(DataSource dataSource, String password) throws java.sql.SQLException {
                return DriverManager.getConnection(url, "sa", "");
            }
        };
        QueryMonitorService monitor = new QueryMonitorService(null, null, null, null) {
            @Override
            public Running start(Long id, String name, String sql, Object[] params) {
                return null;
            }
        };
        DataSourceStatements statements = new DataSourceStatements(null, monitor, jdbc);
        DataSource source = new DataSource();
        source.setId(1L);
        source.setDriverClass("org.h2.Driver");
        source.setConnectionUrl(url);

        statements.executeQuery(source, "UPDATE users SET role = 'ADMIN'", null, 0, null, true);
        assertEquals("USER", h2.queryForObject("SELECT role FROM users", String.class));

        statements.executeQuery(source, "UPDATE users SET role = 'ADMIN'", null, 0, null, false);
        assertEquals("ADMIN", h2.queryForObject("SELECT role FROM users", String.class));
    }
}
