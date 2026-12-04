package ai.octryx.capisco.datamanagement.datasource.service;

import org.springframework.jdbc.datasource.DelegatingDataSource;

import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.Locale;

/**
 * Hands out connections for reading only: flagged read-only and, where the database has transactions, inside a
 * READ ONLY transaction that is always rolled back. A statement that slips past the text checks still cannot write.
 */
public final class ReadOnlyDataSource extends DelegatingDataSource {

    /** How the database is held to reading. */
    public enum Guard {
        /** PostgreSQL: autocommit off, SET TRANSACTION READ ONLY, rollback on close. */
        POSTGRES_TRANSACTION,
        /** MySQL, H2 and other transactional drivers: read-only flag, autocommit off, rollback on close. */
        TRANSACTION,
        /** ClickHouse and Trino: the read-only flag only; ClickHouse gets readonly in its pool settings. */
        FLAG_ONLY;

        public static Guard forDriver(String driverClass, String url) {
            String d = ((driverClass == null ? "" : driverClass) + " " + (url == null ? "" : url)).toLowerCase(Locale.ROOT);
            if (d.contains("clickhouse") || d.contains("trino")) return FLAG_ONLY;
            if (d.contains("postgres") || d.isBlank()) return POSTGRES_TRANSACTION;
            return TRANSACTION;
        }
    }

    private final Guard guard;

    public ReadOnlyDataSource(javax.sql.DataSource target, Guard guard) {
        super(target);
        this.guard = guard;
    }

    public Guard guard() {
        return guard;
    }

    @Override
    public Connection getConnection() throws SQLException {
        return guard(obtainTargetDataSource().getConnection(), guard);
    }

    @Override
    public Connection getConnection(String username, String password) throws SQLException {
        return guard(obtainTargetDataSource().getConnection(username, password), guard);
    }

    /** The connection held to reading by {@code guard}; closing it rolls back and closes the original. */
    public static Connection guard(Connection connection, Guard guard) throws SQLException {
        try {
            connection.setReadOnly(true);
            if (guard != Guard.FLAG_ONLY) {
                connection.setAutoCommit(false);
            }
            if (guard == Guard.POSTGRES_TRANSACTION) {
                try (Statement s = connection.createStatement()) {
                    s.execute("SET TRANSACTION READ ONLY");
                }
            }
        } catch (SQLException | RuntimeException e) {
            connection.close();
            throw e;
        }
        return (Connection) Proxy.newProxyInstance(Connection.class.getClassLoader(), new Class<?>[]{Connection.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "commit" -> throw new SQLException("A read-only connection never commits.");
                    case "setReadOnly", "setAutoCommit" -> null;
                    case "isReadOnly" -> true;
                    case "close" -> {
                        release(connection, guard);
                        yield null;
                    }
                    default -> invoke(connection, method, args);
                });
    }

    private static void release(Connection connection, Guard guard) throws SQLException {
        try {
            if (guard != Guard.FLAG_ONLY && !connection.isClosed()) {
                connection.rollback();
                connection.setAutoCommit(true);
            }
            if (!connection.isClosed()) connection.setReadOnly(false);
        } finally {
            connection.close();
        }
    }

    private static Object invoke(Connection connection, java.lang.reflect.Method method, Object[] args) throws Throwable {
        try {
            return method.invoke(connection, args);
        } catch (InvocationTargetException e) {
            throw e.getCause();
        }
    }
}
