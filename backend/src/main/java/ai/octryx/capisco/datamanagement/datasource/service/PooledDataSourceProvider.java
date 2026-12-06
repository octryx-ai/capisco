package ai.octryx.capisco.datamanagement.datasource.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import com.zaxxer.hikari.HikariConfig;
import com.zaxxer.hikari.HikariDataSource;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.ConcurrentHashMap;

/** Open connections to foreign data sources, reused instead of established anew every time. */
@Component
public class PooledDataSourceProvider {

    private static final Logger logger = LoggerFactory.getLogger(PooledDataSourceProvider.class);

    /** {@code handed} is what callers get: the pool itself, or the pool behind TrinoAccess#impersonating. */
    private record Entry(String fingerprint, HikariDataSource pool, javax.sql.DataSource handed) { }

    private final Map<Long, Entry> pools = new ConcurrentHashMap<>();

    private final ai.octryx.capisco.environment.EnvironmentVariableService variables;

    public PooledDataSourceProvider(
            ai.octryx.capisco.environment.EnvironmentVariableService variables) {
        this.variables = variables;
    }

    /**
     * Deliberately small: these are connections to FOREIGN databases, and
     * several instances of this application add up over there. Better to wait a
     * moment than to clog the other side's database with connections.
     */
    @Value("${app.datasource.pool.max:8}")
    private int maximum = 8;

    @Value("${app.datasource.pool.idle-timeout-ms:600000}")
    private long idleMs = 600_000;

    /**
     * How many connections stay WARM. With 0 the pool returns everything when idle - and the next
     * user pays the full setup (hundreds of milliseconds against nothing with a warm connection).
     */
    @Value("${app.datasource.pool.min-idle:1}")
    private int minimumIdle = 1;

    @Value("${app.datasource.pool.connection-timeout-ms:15000}")
    private long waitTimeMs = 15_000;

    /**
     * ClickHouse and Trino are built for many concurrent readers, and a page asks them several
     * things at once: a dashboard page can start a dozen or more queries together, and a small pool
     * with one warm connection makes the last ones wait for seconds (goal: every page within one
     * second).
     */
    @Value("${app.datasource.pool.analytics-max:16}")
    private int analyticsMaximum = 16;

    @Value("${app.datasource.pool.analytics-min-idle:4}")
    private int analyticsMinimumIdle = 4;

    /** ClickHouse setting for the reading pools; 2 forbids writes but keeps per-query settings (max_result_rows). */
    @Value("${app.datasource.clickhouse-read-only:2}")
    private String clickHouseReadOnly = "2";

    private final Map<Long, Entry> readPools = new ConcurrentHashMap<>();

    /** Time zone of every new connection where the engine takes one (see {@link SessionTimeZone}); blank or jvm = none. */
    @Value("${app.datasource.session-time-zone:UTC}")
    private String sessionTimeZone = "UTC";

    /**
     * Connections for the read paths: flagged read-only and, where the database has transactions, inside a
     * rolled-back READ ONLY transaction. ClickHouse gets a pool of its own with the readonly setting.
     */
    public javax.sql.DataSource forReading(DataSource ds, String url, String user, String password) {
        ReadOnlyDataSource.Guard guard = ReadOnlyDataSource.Guard.forDriver(ds.getDriverClass(), url);
        boolean clickHouse = (String.valueOf(ds.getDriverClass()) + " " + url).toLowerCase().contains("clickhouse");
        if (!clickHouse || clickHouseReadOnly == null || clickHouseReadOnly.isBlank()) {
            return new ReadOnlyDataSource(forValue(ds, url, user, password), guard);
        }
        String resolvedUrl = variables.resolve(url);
        String resolvedUser = variables.resolve(user);
        String resolvedPassword = variables.resolve(password);
        String fingerprint = resolvedUrl + "|" + resolvedUser + "|" + (resolvedPassword == null ? "" : Integer.toHexString(resolvedPassword.hashCode()))
                + "|" + ds.getDriverClass() + "|readonly=" + clickHouseReadOnly;
        synchronized (this) {
            Entry present = readPools.get(ds.getId());
            if (present == null || !Objects.equals(present.fingerprint(), fingerprint)) {
                if (present != null) close(present.pool());
                HikariDataSource fresh = build(ds, resolvedUrl, resolvedUser, resolvedPassword, null, true);
                present = new Entry(fingerprint, fresh, new ReadOnlyDataSource(fresh, guard));
                readPools.put(ds.getId(), present);
            }
            return present.handed();
        }
    }

    public javax.sql.DataSource forValue(DataSource ds, String url, String user, String password) {
        // Resolve references to environment variables only HERE: in the database
        // and in every export ${NAME} stands, the connection is made with the value.
        url = variables.resolve(url);
        user = variables.resolve(user);
        password = variables.resolve(password);
        String tokenFile = TrinoAccess.usesTokenFile(ds) ? variables.resolve(ds.getTokenFile().trim()) : null;
        String fingerprint = url + "|" + user + "|" + (password == null ? "" : Integer.toHexString(password.hashCode()))
                + "|" + ds.getDriverClass()
                + "|" + (tokenFile != null ? "token:" + tokenFile : "")
                + "|" + (TrinoAccess.impersonates(ds) ? "as-user" : "");
        Entry present = pools.get(ds.getId());
        if (present != null && Objects.equals(present.fingerprint(), fingerprint)) {
            return present.handed();
        }
        synchronized (this) {
            present = pools.get(ds.getId());
            if (present != null && Objects.equals(present.fingerprint(), fingerprint)) {
                return present.handed();
            }
            if (present != null) {
                logger.info("Data source {} has changed - the old connection pool is being closed"
                        + " (was {}, now {})", ds.getName(), present.fingerprint(), fingerprint);
                close(present.pool());
            }
            HikariDataSource fresh = build(ds, url, user, password, tokenFile, false);
            javax.sql.DataSource handed = TrinoAccess.impersonates(ds) ? TrinoAccess.impersonating(fresh) : fresh;
            pools.put(ds.getId(), new Entry(fingerprint, fresh, handed));
            return handed;
        }
    }

    private HikariDataSource build(DataSource ds, String url, String user, String password, String tokenFile,
                                   boolean reading) {
        HikariConfig k = new HikariConfig();
        k.setPoolName("ds-" + ds.getId() + "-" + ds.getName() + (reading ? "-read" : ""));
        if (reading) {
            // server-side: the ClickHouse session cannot write, whatever the statement says
            k.addDataSourceProperty("clickhouse_setting_readonly", clickHouseReadOnly.trim());
        }

        /* Who is asking, said to the database itself. */
        String whoIsAsking = "Capisco/" + instanceName() + " ds-" + ds.getId() + "-" + ds.getName();
        String driver = ds.getDriverClass() == null ? "" : ds.getDriverClass().toLowerCase();
        if (driver.contains("trino")) {
            k.addDataSourceProperty("source", whoIsAsking);
        } else if (driver.isEmpty() || driver.contains("postgresql")) {
            k.addDataSourceProperty("ApplicationName", whoIsAsking);
        }
        if (tokenFile != null) {
            // The token comes from a file that is renewed hourly: read for every
            // new connection (TrinoAccess), so Hikari gets a source, not a URL.
            java.util.Properties fixed = new java.util.Properties();
            fixed.putAll(k.getDataSourceProperties());
            k.setDataSource(TrinoAccess.tokenFileSource(url, fixed, tokenFile));
        } else {
            k.setJdbcUrl(url);
            k.setUsername(user);
            if (password != null && !password.isEmpty()) {
                k.setPassword(password);
            }
            if (ds.getDriverClass() != null && !ds.getDriverClass().isBlank()) {
                k.setDriverClassName(ds.getDriverClass());
            }
        }
        boolean analytics = driver.contains("clickhouse") || driver.contains("trino");
        int max = analytics && analyticsMaximum > 0 ? analyticsMaximum : maximum;
        int warm = Math.min(max, analytics && analyticsMaximum > 0 ? analyticsMinimumIdle : minimumIdle);
        k.setMaximumPoolSize(max);
        k.setMinimumIdle(warm);
        k.setIdleTimeout(idleMs);
        k.setConnectionTimeout(waitTimeMs);
        // Touch the connection that is held warm regularly. Without that a
        // firewall cuts it silently at some point, and the error only shows up
        // for the next user.
        k.setKeepaliveTime(180_000);
        // A connection that has been standing for hours has often long been cut by a firewall -
        // then only the next access fails.
        k.setMaxLifetime(600_000);
        k.setReadOnly(reading);
        String zone = SessionTimeZone.initSql(ds.getDriverClass(), url, sessionTimeZone);
        if (zone != null) k.setConnectionInitSql(zone);
        logger.info("Connection pool for data source '{}' built (max {}, {} warm)",
                ds.getName(), max, warm);
        return new HikariDataSource(k);
    }

    /**
     * How busy every pool is right now; the pools are deliberately small because they hold
     * connections to somebody else's database.
     */
    public List<Map<String, Object>> status() {
        List<Map<String, Object>> out = new ArrayList<>();
        List<Map.Entry<Long, Entry>> all = new ArrayList<>(pools.entrySet());
        all.addAll(readPools.entrySet());
        for (Map.Entry<Long, Entry> entry : all) {
            HikariDataSource pool = entry.getValue().pool();
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("dataSourceId", entry.getKey());
            row.put("pool", pool.getPoolName());
            try {
                var bean = pool.getHikariPoolMXBean();
                row.put("active", bean.getActiveConnections());
                row.put("idle", bean.getIdleConnections());
                row.put("total", bean.getTotalConnections());
                row.put("waiting", bean.getThreadsAwaitingConnection());
                row.put("maximum", pool.getMaximumPoolSize());
                int free = pool.getMaximumPoolSize() - bean.getActiveConnections();
                row.put("free", free);
                row.put("reading", bean.getThreadsAwaitingConnection() > 0
                        ? bean.getThreadsAwaitingConnection() + " waiting for a connection - the"
                                + " pool is full and something is queuing"
                        : free + " of " + pool.getMaximumPoolSize() + " free");
            } catch (RuntimeException e) {
                // A pool that has just been closed by another caller. Reporting
                // it as unreadable is better than dropping it from the list,
                // which would read as "no such data source".
                row.put("reading", "not readable: " + e.getMessage());
            }
            out.add(row);
        }
        return out;
    }

    /** What this process calls itself, for the connection's name. */
    private static String instanceName() {
        String configured = System.getProperty("app.instance-name",
                System.getenv().getOrDefault("APP_INSTANCE_NAME", ""));
        if (configured != null && !configured.isBlank()) {
            return configured;
        }
        try {
            return java.net.InetAddress.getLocalHost().getHostName();
        } catch (Exception e) {
            return "unknown";
        }
    }

    /** Call after a data source has been changed or deleted. */
    public void forget(Long dataSourceId) {
        Entry path = pools.remove(dataSourceId);
        if (path != null) {
            close(path.pool());
        }
        Entry reading = readPools.remove(dataSourceId);
        if (reading != null) {
            close(reading.pool());
        }
    }

    private void close(HikariDataSource pool) {
        try {
            pool.close();
        } catch (Exception e) {
            logger.warn("The connection pool could not be closed: {}", e.getMessage());
        }
    }

    @PreDestroy
    public void purge() {
        pools.values().forEach(e -> close(e.pool()));
        pools.clear();
        readPools.values().forEach(e -> close(e.pool()));
        readPools.clear();
    }
}
