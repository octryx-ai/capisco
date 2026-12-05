package ai.octryx.capisco.datamanagement.datasource.service;

import com.datastax.oss.driver.api.core.CqlSession;
import com.datastax.oss.driver.api.core.cql.ColumnDefinition;
import com.datastax.oss.driver.api.core.cql.ResultSet;
import com.datastax.oss.driver.api.core.cql.Row;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.net.InetSocketAddress;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Direct SQL/CQL queries for DIRECT data sources: JDBC drivers, or Scylla/Cassandra over the
 * DataStax driver (database = keyspace, schema = datacenter). Connections are cached per data
 * source id.
 */
@Service
public class DirectQueryService {

    private static final Logger logger = LoggerFactory.getLogger(DirectQueryService.class);

    private final MonitoredJdbc monitored;
    private final PooledDataSourceProvider pools;

    public DirectQueryService(MonitoredJdbc monitored, PooledDataSourceProvider pools) {
        this.monitored = monitored;
        this.pools = pools;
    }

    private final Map<Long, JdbcTemplate> jdbcTemplates = new ConcurrentHashMap<>();
    /** A session with the settings it was opened with, so a changed password opens a new one. */
    private record CqlEntry(String fingerprint, CqlSession session) { }

    private final Map<Long, CqlEntry> cqlSessions = new ConcurrentHashMap<>();

    public boolean isScylla(DataSource ds) {
        String driver = ds.getDriverClass() != null ? ds.getDriverClass().toLowerCase() : "";
        return driver.contains("scylla") || driver.contains("cassandra");
    }

    public List<Map<String, Object>> query(DataSource ds, String sql) {
        return isScylla(ds) ? cqlQuery(ds, sql) : jdbcQuery(ds, sql);
    }

    /** Reading SQL with parameters. This only existed for writing until now. */
    public List<Map<String, Object>> query(DataSource ds, String sql, Object... parameter) {
        if (parameter == null || parameter.length == 0) {
            return query(ds, sql);
        }
        if (isScylla(ds)) {
            throw new IllegalArgumentException("Parameters are not supported for this data source");
        }
        return jdbcQuery(ds, sql, parameter);
    }

    /** Upper bound for the rows any read through {@link #read} returns, whatever the statement says. */
    public static final int READ_ROW_CEILING = 20_000;

    /**
     * Reading SQL on a read-only connection (read-only flag, READ ONLY transaction or ClickHouse readonly), capped
     * at {@link #READ_ROW_CEILING} rows. For every path that only ever reads.
     */
    public List<Map<String, Object>> read(DataSource ds, String sql, Object... parameter) {
        if (isScylla(ds)) {
            if (parameter != null && parameter.length > 0) {
                throw new IllegalArgumentException("Parameters are not supported for this data source");
            }
            return cqlQuery(ds, sql);
        }
        return monitored.query(readTemplate(ds), ds.getId(), ds.getName(), sql,
                parameter == null || parameter.length == 0 ? null : parameter);
    }

    /** Built per call (cheap): the pool behind it is cached by the provider and follows changes of the source. */
    private JdbcTemplate readTemplate(DataSource ds) {
        JdbcTemplate template = new JdbcTemplate(pools.forReading(ds, jdbcUrl(ds), ds.getUsername(), ds.getPassword()));
        template.setMaxRows(READ_ROW_CEILING);
        return template;
    }

    /** Writing SQL (INSERT/UPDATE/DELETE) and the number of affected rows. */
    public int update(DataSource ds, String sql) {
        if (isScylla(ds)) {
            throw new IllegalArgumentException("Writing SQL is not supported for this data source");
        }
        return jdbcUpdate(ds, sql);
    }

    /**
     * Writing SQL with parameters. Values do NOT belong in the SQL text: that
     * way quotes or special characters in data cannot change the statement.
     */
    public int update(DataSource ds, String sql, Object... parameter) {
        if (isScylla(ds)) {
            throw new IllegalArgumentException("Writing SQL is not supported for this data source");
        }
        return jdbcUpdate(ds, sql, parameter);
    }

    /**
     * Execute the statement, take the result, then ROLL BACK. For the dry run: some steps change
     * something and still need the result - reserving a number, for instance, is an UPDATE with
     * RETURNING.
     */
    public List<Map<String, Object>> queryAndDiscard(DataSource ds, String sql, Object... parameter) {
        if (isScylla(ds)) {
            throw new IllegalArgumentException("Not supported for this data source");
        }
        javax.sql.DataSource source = jdbcTemplate(ds).getDataSource();
        if (source == null) {
            throw new IllegalStateException("No connection to the data source");
        }
        try (java.sql.Connection connection = source.getConnection()) {
            boolean before = connection.getAutoCommit();
            connection.setAutoCommit(false);
            try (java.sql.PreparedStatement statement = connection.prepareStatement(sql)) {
                if (parameter != null) {
                    for (int i = 0; i < parameter.length; i++) {
                        statement.setObject(i + 1, parameter[i]);
                    }
                }
                List<Map<String, Object>> rows = new ArrayList<>();
                boolean hasResult = statement.execute();
                if (hasResult) {
                    try (java.sql.ResultSet rs = statement.getResultSet()) {
                        var meta = rs.getMetaData();
                        while (rs.next()) {
                            Map<String, Object> row = new java.util.LinkedHashMap<>();
                            for (int c = 1; c <= meta.getColumnCount(); c++) {
                                row.put(meta.getColumnLabel(c).toLowerCase(), JdbcResultReader.read(rs, c));
                            }
                            rows.add(row);
                        }
                    }
                }
                connection.rollback();
                connection.setAutoCommit(before);
                return rows;
            } catch (Exception e) {
                connection.rollback();
                throw e;
            }
        } catch (Exception e) {
            throw new IllegalStateException("Dry-run query failed: " + e.getMessage(), e);
        }
    }

    // ------------------------------------------------------------------ JDBC

    private List<Map<String, Object>> jdbcQuery(DataSource ds, String sql) {
        return jdbcQuery(ds, sql, (Object[]) null);
    }

    private List<Map<String, Object>> jdbcQuery(DataSource ds, String sql, Object... parameter) {
        return monitored.query(jdbcTemplate(ds), ds.getId(), ds.getName(), sql, parameter);
    }

    private int jdbcUpdate(DataSource ds, String sql, Object... parameter) {
        return monitored.change(jdbcTemplate(ds), ds.getId(), ds.getName(), sql, parameter);
    }

    /**
     * The pooled connections behind a data source, for the rare caller that needs a {@link
     * java.sql.Connection} of its own rather than a statement run for it.
     */
    public javax.sql.DataSource connectionsFor(DataSource ds) {
        return jdbcTemplate(ds).getDataSource();
    }

    /**
     * One JdbcTemplate per pool: the provider replaces (and closes) the pool when the connection settings
     * change, and a new pool gets a new template.
     */
    private JdbcTemplate jdbcTemplate(DataSource ds) {
        javax.sql.DataSource pool = pools.forValue(ds, jdbcUrl(ds), ds.getUsername(), ds.getPassword());
        return jdbcTemplates.compute(ds.getId(), (id, present) ->
                present != null && present.getDataSource() == pool ? present : new JdbcTemplate(pool));
    }

    /** The URL from the shared builder, so schema and additional parameters are kept. */
    private String jdbcUrl(DataSource ds) {
        return JdbcUrl.of(ds.isUseCustomUrl(), ds.getConnectionUrl(), ds.getDriverClass(),
                ds.getHost(), ds.getPort(), ds.getDatabase(), ds.getSchema(),
                ds.getAdditionalParameters());
    }

    // ---------------------------------------------------------- Scylla/CQL

    private List<Map<String, Object>> cqlQuery(DataSource ds, String cql) {
        String fingerprint = ds.getHost() + "|" + ds.getPort() + "|" + ds.getDatabase() + "|" + ds.getSchema()
                + "|" + ds.getUsername() + "|" + (ds.getPassword() == null ? "" : Integer.toHexString(ds.getPassword().hashCode()));
        CqlSession session = cqlSessions.compute(ds.getId(), (id, existing) -> {
            if (existing != null && !existing.session().isClosed() && existing.fingerprint().equals(fingerprint)) {
                return existing;
            }
            if (existing != null) {
                existing.session().close();
            }
            var builder = CqlSession.builder()
                    .addContactPoint(new InetSocketAddress(
                            ds.getHost() != null ? ds.getHost() : "localhost",
                            ds.getPort() != null ? ds.getPort() : 9042))
                    .withLocalDatacenter(ds.getSchema() != null && !ds.getSchema().isBlank()
                            ? ds.getSchema() : "datacenter1");
            if (ds.getDatabase() != null && !ds.getDatabase().isBlank()) {
                builder.withKeyspace(ds.getDatabase());
            }
            if (ds.getUsername() != null && !ds.getUsername().isBlank()) {
                builder.withAuthCredentials(ds.getUsername(),
                        ds.getPassword() != null ? ds.getPassword() : "");
            }
            logger.info("Direct Scylla/Cassandra session opened for datasource {} ({}:{})",
                    id, ds.getHost(), ds.getPort());
            return new CqlEntry(fingerprint, builder.build());
        }).session();

        ResultSet resultSet = session.execute(cql);
        List<Map<String, Object>> rows = new ArrayList<>();
        for (Row row : resultSet) {
            Map<String, Object> map = new java.util.LinkedHashMap<>();
            for (ColumnDefinition column : row.getColumnDefinitions()) {
                String name = column.getName().asInternal();
                map.put(name, row.getObject(name));
            }
            rows.add(map);
        }
        return rows;
    }

    @PreDestroy
    void shutdown() {
        cqlSessions.values().forEach(entry -> entry.session().close());
    }
}
