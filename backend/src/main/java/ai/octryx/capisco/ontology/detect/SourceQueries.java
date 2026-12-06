package ai.octryx.capisco.ontology.detect;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.querymonitor.service.MonitoredJdbc;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.List;
import java.util.Map;
import java.util.concurrent.CancellationException;
import java.util.concurrent.atomic.AtomicInteger;
import java.util.function.BooleanSupplier;

/**
 * Detection's queries on one data source: read-only, under the query monitor (which can cancel them) and with a
 * timeout per query. Value samples run through {@link #valuesWithheld}, which keeps the values out of the query log.
 */
public class SourceQueries {

    private final JdbcTemplate template;
    private final DataSource source;
    private final MonitoredJdbc monitored;
    private final QueryMonitorService monitoring;
    private final BooleanSupplier cancelled;
    private final AtomicInteger count = new AtomicInteger();

    public SourceQueries(JdbcTemplate template, DataSource source, MonitoredJdbc monitored,
                         QueryMonitorService monitoring, BooleanSupplier cancelled) {
        this.template = template;
        this.source = source;
        this.monitored = monitored;
        this.monitoring = monitoring;
        this.cancelled = cancelled;
    }

    /** A catalog query; its parameters are names, not data, and are logged like any other query's. */
    public List<Map<String, Object>> rows(String sql, Object... parameters) {
        checkCancelled();
        count.incrementAndGet();
        return monitored.query(template, source.getId(), source.getName(), sql, parameters);
    }

    /**
     * The first column of each row. Neither the bound values nor the driver's error text reach the query log: both
     * may carry sampled data, which is only ever held in memory.
     */
    public List<Object> valuesWithheld(String sql, Object... parameters) {
        return rowsWithheld(sql, parameters).stream().map(row -> row.values().iterator().next()).toList();
    }

    /** Whole rows by column label, kept out of the query log like {@link #valuesWithheld}. */
    public List<Map<String, Object>> rowsWithheld(String sql, Object... parameters) {
        checkCancelled();
        count.incrementAndGet();
        var running = monitoring.start(source.getId(), source.getName(), sql, new Object[0]);
        try {
            List<Map<String, Object>> rows = template.query(con -> {
                var statement = con.prepareStatement(sql);
                for (int i = 0; i < parameters.length; i++) statement.setObject(i + 1, parameters[i]);
                monitoring.noteStatement(running, statement);
                return statement;
            }, (rs, row) -> {
                Map<String, Object> out = new java.util.LinkedHashMap<>();
                for (int c = 1; c <= rs.getMetaData().getColumnCount(); c++) out.put(rs.getMetaData().getColumnLabel(c), rs.getObject(c));
                return out;
            });
            monitoring.finish(running, rows.size(), null);
            return rows;
        } catch (RuntimeException e) {
            RuntimeException withheld = new IllegalStateException(
                    "Value sample query failed (" + e.getClass().getSimpleName() + ")");
            monitoring.finish(running, null, withheld);
            throw withheld;
        }
    }

    public int queriesRun() {
        return count.get();
    }

    public DataSource source() {
        return source;
    }

    private void checkCancelled() {
        if (cancelled.getAsBoolean()) throw new CancellationException("Detection cancelled");
    }

    /** A catalog name as a quoted identifier; PostgreSQL, ClickHouse and H2 all accept double quotes. */
    public static String quote(String identifier) {
        return "\"" + identifier.replace("\"", "\"\"") + "\"";
    }

    public static String quoteTable(SchemaSnapshot.Table table) {
        return table.schema() == null ? quote(table.name()) : quote(table.schema()) + "." + quote(table.name());
    }
}
