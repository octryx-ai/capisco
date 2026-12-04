package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import io.trino.jdbc.TrinoConnection;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;

import ai.octryx.capisco.security.AllowedDirectory;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.io.PrintWriter;
import java.lang.reflect.InvocationTargetException;
import java.lang.reflect.Proxy;
import java.nio.file.Files;
import java.nio.file.Path;
import java.sql.Connection;
import java.sql.DriverManager;
import java.sql.SQLException;
import java.sql.SQLFeatureNotSupportedException;
import java.util.Properties;
import java.util.function.UnaryOperator;
import java.util.logging.Logger;

/**
 * Trino as the platform runs it: Capisco signs in with a JWT from a mounted, hourly renewed file
 * and asks as the signed-in user. Trino's own rules then decide what comes back.
 */
public final class TrinoAccess {

    static final String TOKEN_DIRECTORY_SETTING = "app.datasources.trino-token-directory";
    private static final int TOKEN_MAX_BYTES = 16 * 1024;
    private static volatile AllowedDirectory tokenDirectory = AllowedDirectory.of(null, TOKEN_DIRECTORY_SETTING);

    private TrinoAccess() {
    }

    public static boolean isTrino(DataSource ds) {
        return ds.getDriverClass() != null && ds.getDriverClass().toLowerCase().contains("trino");
    }

    public static boolean usesTokenFile(DataSource ds) {
        return isTrino(ds) && ds.getTokenFile() != null && !ds.getTokenFile().isBlank();
    }

    public static boolean impersonates(DataSource ds) {
        return isTrino(ds) && ds.isImpersonateUser();
    }

    /** Reads the token file only below the operator's directory; unset = token files are off. */
    public static void allowTokenDirectory(AllowedDirectory directory) {
        tokenDirectory = directory;
    }

    /**
     * The token as it is in the file right now. The path may be a reference (${TRINO_TOKEN_FILE}), so each
     * environment says where its file is.
     */
    static String readToken(String file) throws SQLException {
        Path path;
        try {
            path = tokenDirectory.resolve(file);
        } catch (IllegalArgumentException | IllegalStateException e) {
            throw new SQLException("Trino token file refused: " + e.getMessage());
        }
        try (InputStream in = Files.newInputStream(path)) {
            byte[] bytes = in.readNBytes(TOKEN_MAX_BYTES + 1);
            String token = new String(bytes, StandardCharsets.UTF_8).trim();
            if (bytes.length > TOKEN_MAX_BYTES || token.isEmpty() || token.contains("\n")) {
                throw new SQLException("Trino token file " + file + " does not hold one token");
            }
            return token;
        } catch (IOException e) {
            throw new SQLException("Trino token file " + file + " is not readable", e);
        }
    }

    /**
     * Properties for one new connection. With a token file the token replaces
     * user and password; otherwise exactly what
     * {@code DriverManager.getConnection(url, user, password)} would send.
     */
    public static Properties properties(DataSource ds, UnaryOperator<String> resolve,
                                        String user, String password) throws SQLException {
        Properties p = new Properties();
        if (usesTokenFile(ds)) {
            p.setProperty("accessToken", readToken(resolve.apply(ds.getTokenFile())));
            return p;
        }
        if (user != null) {
            p.setProperty("user", user);
        }
        if (password != null) {
            p.setProperty("password", password);
        }
        return p;
    }

    /** One unpooled connection (connection test, metadata browsing) - as the principal itself. */
    public static Connection open(DataSource ds, UnaryOperator<String> resolve,
                                  String url, String user, String password) throws SQLException {
        return DriverManager.getConnection(url, properties(ds, resolve, user, password));
    }

    /** The signed-in user, null for anything that runs without one. */
    static String signedInUser() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || "anonymousUser".equals(auth.getPrincipal())) {
            return null;
        }
        return auth.getName();
    }

    /** For the pool: every new physical connection reads the token file anew. */
    static javax.sql.DataSource tokenFileSource(String url, Properties fixed, String tokenFile) {
        return new Unpooled() {
            @Override
            public Connection getConnection() throws SQLException {
                Properties p = new Properties();
                p.putAll(fixed);
                p.setProperty("accessToken", readToken(tokenFile));
                return DriverManager.getConnection(url, p);
            }
        };
    }

    /** Wraps the pool: session user set on checkout, cleared on return. */
    static javax.sql.DataSource impersonating(javax.sql.DataSource pool) {
        return new Unpooled() {
            @Override
            public Connection getConnection() throws SQLException {
                Connection c = pool.getConnection();
                try {
                    TrinoConnection trino = c.unwrap(TrinoConnection.class);
                    String user = signedInUser();
                    if (user != null) {
                        trino.setSessionUser(user);
                    } else {
                        trino.clearSessionUser();
                    }
                    return clearingOnClose(c, trino);
                } catch (SQLException | RuntimeException e) {
                    c.close();
                    throw e;
                }
            }

            @Override
            public <T> T unwrap(Class<T> iface) throws SQLException {
                return pool.unwrap(iface);
            }

            @Override
            public boolean isWrapperFor(Class<?> iface) throws SQLException {
                return pool.isWrapperFor(iface);
            }
        };
    }

    private static Connection clearingOnClose(Connection c, TrinoConnection trino) {
        return (Connection) Proxy.newProxyInstance(Connection.class.getClassLoader(),
                new Class<?>[] {Connection.class}, (proxy, method, args) -> {
                    if ("close".equals(method.getName()) && method.getParameterCount() == 0) {
                        try {
                            trino.clearSessionUser();
                        } finally {
                            c.close();
                        }
                        return null;
                    }
                    try {
                        return method.invoke(c, args);
                    } catch (InvocationTargetException e) {
                        throw e.getCause();
                    }
                });
    }

    /** The parts of DataSource nobody here needs. */
    private abstract static class Unpooled implements javax.sql.DataSource {
        @Override
        public Connection getConnection(String username, String password) throws SQLException {
            throw new SQLFeatureNotSupportedException("credentials come from the data source");
        }

        @Override
        public PrintWriter getLogWriter() {
            return null;
        }

        @Override
        public void setLogWriter(PrintWriter out) {
        }

        @Override
        public void setLoginTimeout(int seconds) {
        }

        @Override
        public int getLoginTimeout() {
            return 0;
        }

        @Override
        public Logger getParentLogger() throws SQLFeatureNotSupportedException {
            throw new SQLFeatureNotSupportedException();
        }

        @Override
        public <T> T unwrap(Class<T> iface) throws SQLException {
            throw new SQLException("not a wrapper for " + iface);
        }

        @Override
        public boolean isWrapperFor(Class<?> iface) throws SQLException {
            return false;
        }
    }
}
