package ai.octryx.capisco.querymonitor.service;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.PreparedStatementCreator;
import org.springframework.jdbc.core.RowMapperResultSetExtractor;
import org.springframework.jdbc.support.JdbcUtils;
import org.springframework.stereotype.Component;
import org.springframework.util.LinkedCaseInsensitiveMap;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * The monitored path every query to a foreign data source runs through, shared by flows and pages.
 * Uses a PreparedStatementCreator to get hold of the statement, so a stuck query can be cancelled.
 */
@Component
public class MonitoredJdbc {

    /** The schema belongs to the result set, including a successful zero-row result. */
    public record QueryData(List<String> columns, List<Map<String, Object>> rows) { }

    private final QueryMonitorService monitoring;

    public MonitoredJdbc(QueryMonitorService monitoring) {
        this.monitoring = monitoring;
    }

    public List<Map<String, Object>> query(JdbcTemplate template, Long dataSourceId,
                                             String dataSourceName, String sql, Object... parameter) {
        var running = monitoring.start(dataSourceId, dataSourceName, sql, parameter);
        try {
            List<Map<String, Object>> rows = template.query(
                    producer(sql, parameter, running),
                    new RowMapperResultSetExtractor<>(new ai.octryx.capisco.datamanagement.datasource.service.JdbcResultReader.RowMapper()));
            List<Map<String, Object>> result = rows != null ? rows : new ArrayList<>();
            monitoring.finish(running, result.size(), null);
            return result;
        } catch (RuntimeException e) {
            monitoring.finish(running, null, e);
            throw e;
        }
    }

    /**
     * Same monitored statement and row mapper as {@link #query}, with its JDBC
     * labels retained even when the result has no rows. Other callers keep the
     * established list-only path and incur no extra metadata inspection.
     */
    public QueryData queryWithMetadata(JdbcTemplate template, Long dataSourceId,
                                       String dataSourceName, String sql, Object... parameter) {
        var running = monitoring.start(dataSourceId, dataSourceName, sql, parameter);
        try {
            QueryData result =
                    template.query(
                            producer(sql, parameter, running),
                            resultSet -> {
                                var metadata = resultSet.getMetaData();
                                // Match ColumnMapRowMapper's case-insensitive, first-label map
                                // semantics instead of leaking duplicate Foo/FOO definitions.
                                var names =
                                        new LinkedCaseInsensitiveMap<Boolean>(
                                                metadata.getColumnCount());
                                for (int i = 1; i <= metadata.getColumnCount(); i++) {
                                    names.putIfAbsent(
                                            JdbcUtils.lookupColumnName(metadata, i), Boolean.TRUE);
                                }
                                var mapped =
                                        new RowMapperResultSetExtractor<>(
                                                        new ai.octryx.capisco.datamanagement
                                                                .datasource.service.JdbcResultReader
                                                                .RowMapper())
                                                .extractData(resultSet);
                                List<Map<String, Object>> rows =
                                        mapped != null ? mapped : new ArrayList<>();
                                // Preserve the exact established row-key spelling/order for
                                // nonempty results; the metadata map supplies the empty case.
                                List<String> columns =
                                        new ArrayList<>(
                                                rows.isEmpty()
                                                        ? names.keySet()
                                                        : rows.get(0).keySet());
                                return new QueryData(columns, rows);
                            });
            if (result == null) result = new QueryData(new ArrayList<>(), new ArrayList<>());
            monitoring.finish(running, result.rows().size(), null);
            return result;
        } catch (RuntimeException e) {
            monitoring.finish(running, null, e);
            throw e;
        }
    }

    public int change(JdbcTemplate template, Long dataSourceId, String dataSourceName,
                         String sql, Object... parameter) {
        var running = monitoring.start(dataSourceId, dataSourceName, sql, parameter);
        try {
            int rows = template.update(producer(sql, parameter, running));
            monitoring.finish(running, rows, null);
            return rows;
        } catch (RuntimeException e) {
            monitoring.finish(running, null, e);
            throw e;
        }
    }

    /**
     * Creates the statement, sets the values and reports it to the monitoring.
     *
     * The values are set here rather than through a setter of their own: the
     * matching method of JdbcTemplate is not public, and having both in one
     * place is less confusing anyway.
     */
    private PreparedStatementCreator producer(String sql, Object[] parameter,
                                              QueryMonitorService.Running running) {
        return con -> {
            var statement = con.prepareStatement(sql);
            if (parameter != null) {
                for (int i = 0; i < parameter.length; i++) {
                    statement.setObject(i + 1, parameter[i]);
                }
            }
            monitoring.noteStatement(running, statement);
            return statement;
        };
    }
}
