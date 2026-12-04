package ai.octryx.capisco.datamanagement.datasource.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;

import java.sql.Connection;
import java.sql.SQLException;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Audit finding 3b: read paths get connections that are flagged read-only, never commit and roll back on close. */
class ReadOnlyDataSourceTest {

    @Test
    @DisplayName("A guarded connection is read-only, outside autocommit, cannot commit and rolls back what slipped through")
    void guardedConnectionsNeverCommit() throws Exception {
        DriverManagerDataSource h2 = new DriverManagerDataSource(
                "jdbc:h2:mem:readonly_" + System.nanoTime() + ";DB_CLOSE_DELAY=-1", "sa", "");
        new JdbcTemplate(h2).execute("CREATE TABLE users (name VARCHAR(10), role VARCHAR(10))");
        new JdbcTemplate(h2).execute("INSERT INTO users VALUES ('me', 'USER')");
        ReadOnlyDataSource guarded = new ReadOnlyDataSource(h2, ReadOnlyDataSource.Guard.TRANSACTION);
        try (Connection c = guarded.getConnection()) {
            assertTrue(c.isReadOnly());
            assertFalse(c.getAutoCommit());
            c.setAutoCommit(true);
            c.setReadOnly(false);
            assertTrue(c.isReadOnly(), "the flags cannot be switched back by the caller");
            // H2 treats the flag as a hint: the write runs, but is never committed
            c.createStatement().executeUpdate("UPDATE users SET role = 'ADMIN'");
            assertThrows(SQLException.class, c::commit);
        }
        assertEquals("USER", new JdbcTemplate(h2).queryForObject("SELECT role FROM users", String.class));
    }

    @Test
    @DisplayName("The guard follows the engine: Postgres transaction, ClickHouse/Trino flag only, others transaction")
    void guardPerEngine() {
        assertEquals(ReadOnlyDataSource.Guard.POSTGRES_TRANSACTION, ReadOnlyDataSource.Guard.forDriver("org.postgresql.Driver", null));
        assertEquals(ReadOnlyDataSource.Guard.POSTGRES_TRANSACTION, ReadOnlyDataSource.Guard.forDriver(null, null));
        assertEquals(ReadOnlyDataSource.Guard.FLAG_ONLY, ReadOnlyDataSource.Guard.forDriver("com.clickhouse.jdbc.ClickHouseDriver", null));
        assertEquals(ReadOnlyDataSource.Guard.FLAG_ONLY, ReadOnlyDataSource.Guard.forDriver("io.trino.jdbc.TrinoDriver", null));
        assertEquals(ReadOnlyDataSource.Guard.TRANSACTION, ReadOnlyDataSource.Guard.forDriver("org.h2.Driver", null));
    }
}
