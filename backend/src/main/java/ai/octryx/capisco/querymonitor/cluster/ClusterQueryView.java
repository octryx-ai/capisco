package ai.octryx.capisco.querymonitor.cluster;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/**
 * What is running on the databases from any pod, read from {@code pg_stat_activity} where every pod's statements meet.
 * Origin and user come from the local registry where this pod started the statement.
 */
@Service
public class ClusterQueryView {

    private static final Logger log = LoggerFactory.getLogger(ClusterQueryView.class);

    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;

    public ClusterQueryView(DataSourceRepository dataSources, DirectQueryService queries) {
        this.dataSources = dataSources;
        this.queries = queries;
    }

    /**
     * Every statement running on every registered SQL data source.
     *
     * <p>A data source that cannot be reached is reported as such rather than
     * left out: an unreachable database is itself the answer to "why is
     * everything slow", and silently showing an empty list would hide it.
     */
    public Map<String, Object> running() {
        List<Map<String, Object>> rows = new ArrayList<>();
        List<Map<String, Object>> unreachable = new ArrayList<>();

        for (DataSource source : dataSources.findAll()) {
            if (!isPostgres(source)) {
                continue;
            }
            try {
                for (Map<String, Object> row : queries.query(source, """
                        SELECT pid,
                               coalesce(application_name, '')            AS application,
                               usename                                   AS db_user,
                               state,
                               coalesce(wait_event_type, '')             AS wait_type,
                               coalesce(wait_event, '')                  AS wait_event,
                               round(extract(epoch FROM (now() - query_start)))::bigint
                                                                         AS running_seconds,
                               query_start,
                               /*
                                * The identity of this particular run, as a
                                * number. A formatted timestamp cannot be
                                * compared back: this list is serialised as UTC
                                * with a T and a Z, and query_start::text comes
                                * out of Postgres as local time with an offset -
                                * so a string comparison rejects even the right
                                * one, and a guard built on it would refuse
                                * every cancellation.
                                */
                               extract(epoch FROM query_start)            AS started_epoch,
                               left(query, 4000)                         AS query
                          FROM pg_stat_activity
                         WHERE datname = current_database()
                           AND pid <> pg_backend_pid()
                           AND state = 'active'
                           /*
                            * Our own look at the activity view would otherwise
                            * appear in its own answer, on every refresh, as the
                            * newest running query - which is noise that arrives
                            * exactly when somebody is scanning the list.
                            */
                           AND query NOT LIKE '%pg_stat_activity%'
                         ORDER BY query_start
                        """)) {
                    Map<String, Object> entry = new LinkedHashMap<>(row);
                    entry.put("dataSourceId", source.getId());
                    entry.put("dataSource", source.getName());
                    entry.put("startedBy", readApplication(String.valueOf(row.get("application"))));
                    entry.put("reading", reading(row));
                    rows.add(entry);
                }
            } catch (RuntimeException e) {
                Map<String, Object> problem = new LinkedHashMap<>();
                problem.put("dataSourceId", source.getId());
                problem.put("dataSource", source.getName());
                problem.put("error", e.getMessage());
                unreachable.add(problem);
            }
        }

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("running", rows);
        body.put("count", rows.size());
        body.put("unreachable", unreachable);
        body.put("message", message(rows, unreachable));
        return body;
    }

    /**
     * Stops a statement from any pod, re-checking the query start time because pids are reused.
     * {@code terminate} closes the whole connection instead, rolling back its transaction.
     */
    public Map<String, Object> cancel(long dataSourceId, int pid, Double startedEpoch,
                                      boolean terminate) {
        DataSource source = dataSources.findById(dataSourceId).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + dataSourceId));

        // Compared as an epoch number in the database: formatted timestamps differ in spelling.
        List<Map<String, Object>> still = queries.query(source, """
                SELECT extract(epoch FROM query_start)     AS started_epoch,
                       query_start::text                   AS started,
                       left(query, 200)                    AS query
                  FROM pg_stat_activity WHERE pid = ? AND state = 'active'
                """, pid);
        if (still.isEmpty()) {
            return Map.of("cancelled", false, "message",
                    "Nothing is running under that process id any more - it finished, or"
                            + " somebody else stopped it.");
        }
        Object nowEpoch = still.get(0).get("started_epoch");
        if (startedEpoch != null && nowEpoch instanceof Number number
                && Math.abs(number.doubleValue() - startedEpoch) > 0.001) {
            return Map.of("cancelled", false, "message",
                    "That process is now running a different statement, started at "
                            + still.get(0).get("started") + ". Process ids get reused, so this"
                            + " was refused rather than stopping something innocent. Look at the"
                            + " list again.");
        }

        List<Map<String, Object>> result = queries.query(source,
                terminate ? "SELECT pg_terminate_backend(?) AS stopped"
                          : "SELECT pg_cancel_backend(?) AS stopped", pid);
        boolean stopped = !result.isEmpty()
                && Boolean.TRUE.equals(result.get(0).values().iterator().next());
        log.info("Query on {} pid {} {}: {}", source.getName(), pid,
                terminate ? "terminated" : "cancelled", stopped);

        return Map.of("cancelled", stopped, "message", stopped
                ? (terminate
                        ? "The connection was closed. Anything it had open in a transaction is"
                                + " rolled back."
                        : "Asked the statement to stop. It ends at the next point the server can"
                                + " interrupt it, which is usually immediate and occasionally"
                                + " not.")
                : "The server refused - most often because the statement is already ending, or"
                        + " because this login may not stop other people's sessions.");
    }

    /** The pod and data source out of a connection's name, where it carries one. */
    private static String readApplication(String application) {
        if (application.startsWith("Capisco/")) {
            return application.substring("Capisco/".length());
        }
        return application.isBlank() ? "unnamed connection" : application;
    }

    private static String reading(Map<String, Object> row) {
        long seconds = row.get("running_seconds") instanceof Number n ? n.longValue() : 0;
        String waiting = String.valueOf(row.getOrDefault("wait_event", ""));
        String on = waiting.isBlank() ? "working"
                : "waiting on " + row.get("wait_type") + "/" + waiting;
        if (seconds < 60) {
            return "Running " + seconds + "s, " + on + ".";
        }
        return "Running " + (seconds / 60) + " minutes, " + on + ".";
    }

    private static String message(List<Map<String, Object>> rows,
                                  List<Map<String, Object>> unreachable) {
        StringBuilder text = new StringBuilder();
        text.append(rows.isEmpty()
                ? "Nothing is running on any reachable data source."
                : rows.size() + " statement" + (rows.size() == 1 ? "" : "s")
                        + " running, across every pod - this comes from the databases"
                        + " themselves rather than from one instance's memory.");
        if (!unreachable.isEmpty()) {
            text.append(" ").append(unreachable.size()).append(" data source")
                    .append(unreachable.size() == 1 ? "" : "s")
                    .append(" could not be asked at all, which is worth looking at before"
                            + " anything else.");
        }
        return text.toString();
    }

    private static boolean isPostgres(DataSource source) {
        String driver = source.getDriverClass() == null ? ""
                : source.getDriverClass().toLowerCase(Locale.ROOT);
        return driver.contains("postgres");
    }
}
