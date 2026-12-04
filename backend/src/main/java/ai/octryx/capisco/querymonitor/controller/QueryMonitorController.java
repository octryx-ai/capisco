package ai.octryx.capisco.querymonitor.controller;

import ai.octryx.capisco.datamanagement.advisor.PlanEngine;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.querymonitor.cluster.ClusterQueryView;
import ai.octryx.capisco.querymonitor.service.QueryMonitorService;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.*;

/** Observation of, and intervention in, queries: what is stuck, stop it, reproduce it. */
@RestController
@RequestMapping("/api/query-monitor")
public class QueryMonitorController {

    private final QueryMonitorService monitoring;
    private final QueryLogRepository queryLog;
    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;
    private final AuditTrailService audit;
    private final ClusterQueryView cluster;

    public QueryMonitorController(QueryMonitorService monitoring,
                                  QueryLogRepository queryLog,
                                  DataSourceRepository dataSources,
                                  DirectQueryService queries,
                                  AuditTrailService audit,
                                  ClusterQueryView cluster) {
        this.cluster = cluster;
        this.monitoring = monitoring;
        this.queryLog = queryLog;
        this.dataSources = dataSources;
        this.queries = queries;
        this.audit = audit;
    }

    @GetMapping("/overview")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> overview(@RequestParam(defaultValue = "24") int hours) {
        return monitoring.overview(hours);
    }

    /** What is running right now, the longest first. A running query appears in no log until it finishes. */
    @GetMapping("/running")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> running() {
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (var l : monitoring.running()) {
            Map<String, Object> z = new LinkedHashMap<>();
            z.put("id", l.id);
            z.put("datasourceId", l.datasourceId);
            z.put("datasourceName", l.datasourceName);
            z.put("sql", l.sql);
            z.put("params", l.params);
            z.put("origin", l.origin.kind());
            z.put("originDetail", l.origin.detail());
            z.put("username", l.username);
            z.put("startedAt", l.start);
            z.put("runningMs", l.durationMs());
            z.put("slow", l.durationMs() >= monitoring.getThresholdMs());
            allEntries.add(z);
        }
        allEntries.sort((a, b) -> Long.compare((Long) b.get("runningMs"), (Long) a.get("runningMs")));
        return allEntries;
    }

    /**
     * Everything running on the databases, from any pod; {@code /running} only knows this process.
     * Named connections tell which instance started what (see PooledDataSourceProvider).
     */
    @GetMapping("/running/everywhere")
    @PreAuthorize("hasRole('ADMIN')")
    public Map<String, Object> runningEverywhere() {
        return cluster.running();
    }

    /**
     * Stops a statement on any pod; the epoch start time is re-checked because pids are reused.
     * {@code terminate} closes the connection instead, rolling back whatever was in flight.
     */
    @PostMapping("/running/everywhere/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> cancelEverywhere(@RequestBody ClusterCancel request,
                                              Authentication auth) {
        Map<String, Object> result = cluster.cancel(request.dataSourceId(), request.pid(),
                request.startedEpoch(), request.terminate());
        if (Boolean.TRUE.equals(result.get("cancelled"))) {
            // Recorded so an intervention can be told apart from a defect afterwards.
            audit.writeAuditEntry(request.terminate() ? "QUERY_TERMINATED" : "QUERY_CANCELLED",
                    "QUERY", String.valueOf(request.pid()),
                    "stopped on data source " + request.dataSourceId() + " by hand", "SUCCESS",
                    null, null, null, null, auth != null ? auth.getName() : null, null);
        }
        return ResponseEntity.ok(result);
    }

    /** Which statement to stop, and the proof that it is still that one. */
    public record ClusterCancel(long dataSourceId, int pid, Double startedEpoch,
                                boolean terminate) {
    }

    /** Stop a running query; recorded so an intervention can be told apart from a defect. */
    @PostMapping("/running/{id}/cancel")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> cancel(@PathVariable String id, Authentication auth) {
        boolean ok = monitoring.cancel(id);
        if (ok) {
            audit.writeAuditEntry("QUERY_CANCELLED", "QUERY", id,
                    "running query stopped by hand", "SUCCESS",
                    null, null, null, null, auth != null ? auth.getName() : null, null);
        }
        return ok
                ? ResponseEntity.ok(Map.of("cancelled", true))
                : ResponseEntity.badRequest().body(Map.of(
                        "cancelled", false,
                        "error", "Query is no longer running, or the driver has not started it yet"));
    }

    /** The log: either the slowest or the newest. */
    @GetMapping("/log")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> queryLog(@RequestParam(defaultValue = "24") int hours,
                                               @RequestParam(defaultValue = "slow") String sort,
                                               @RequestParam(defaultValue = "100") int limit) {
        LocalDateTime since = LocalDateTime.now().minusHours(hours);
        var page = PageRequest.of(0, Math.min(limit, 500));
        List<QueryLog> entries = "recent".equals(sort)
                ? queryLog.findByExecutedAtAfterOrderByExecutedAtDesc(since, page)
                : queryLog.findByExecutedAtAfterOrderByExecutionTimeDesc(since, page);
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (QueryLog q : entries) {
            allEntries.add(asMap(q));
        }
        return allEntries;
    }

    /** Bundled by query shape: the same slow shape many times is the finding, a single one is chance. */
    @GetMapping("/grouped")
    @PreAuthorize("hasRole('ADMIN')")
    public List<Map<String, Object>> grouped(@RequestParam(defaultValue = "24") int hours,
                                                @RequestParam(defaultValue = "50") int limit) {
        LocalDateTime since = LocalDateTime.now().minusHours(hours);
        List<Map<String, Object>> allEntries = new ArrayList<>();
        for (Object[] r : queryLog.grouped(since, PageRequest.of(0, Math.min(limit, 200)))) {
            Map<String, Object> z = new LinkedHashMap<>();
            z.put("fingerprint", r[0]);
            z.put("count", r[1]);
            z.put("avgMs", r[2] == null ? 0 : Math.round(((Number) r[2]).doubleValue()));
            z.put("maxMs", r[3]);
            z.put("exampleId", r[4]);
            z.put("lastSeen", r[5]);
            z.put("failures", r[6]);
            z.put("slow", r[2] != null && ((Number) r[2]).doubleValue() >= monitoring.getThresholdMs());
            allEntries.add(z);
        }
        return allEntries;
    }

    @GetMapping("/log/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> entry(@PathVariable Long id) {
        return queryLog.findById(id)
                .map(q -> ResponseEntity.ok(asMap(q)))
                .orElse(ResponseEntity.notFound().build());
    }

    /** Fetch the execution plan. Only {@code EXPLAIN}, never {@code EXPLAIN ANALYZE}, which really executes the query. */
    @PostMapping("/log/{id}/explain")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> plan(@PathVariable Long id) {
        var found = queryLog.findById(id);
        if (found.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        QueryLog q = found.get();
        String error = readOnlyAccess(q.getQuery());
        if (error != null) {
            return ResponseEntity.badRequest().body(Map.of("error", error));
        }
        DataSource ds = q.getDataSource();
        if (ds == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Datasource is no longer available"));
        }
        try {
            Object[] values = q.getParams() == null ? new Object[0] : q.getParams().toArray();
            // The engine's own EXPLAIN - the Postgres form is a syntax error on ClickHouse.
            PlanEngine engine = PlanEngine.of(ds);
            var rows = queries.query(ds, engine.planStatement(q.getQuery(), false, ds.getName()), values);
            List<String> plan = new ArrayList<>();
            for (var row : rows) {
                // ClickHouse answers one row per line, Trino one row holding the whole text.
                row.values().stream().filter(java.util.Objects::nonNull)
                        .forEach(v -> plan.addAll(List.of(String.valueOf(v).split("\\R"))));
            }
            return ResponseEntity.ok(Map.of("plan", plan, "engine", engine.label(),
                    "measurable", engine.measurable()));
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of("error", e.getMessage()));
        }
    }

    /** The same query with the same values once more, for reproducing. Read queries only. */
    @PostMapping("/log/{id}/rerun")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> again(@PathVariable Long id, Authentication auth) {
        var found = queryLog.findById(id);
        if (found.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        QueryLog q = found.get();
        String error = readOnlyAccess(q.getQuery());
        if (error != null) {
            return ResponseEntity.badRequest().body(Map.of("error", error));
        }
        DataSource ds = q.getDataSource();
        if (ds == null) {
            return ResponseEntity.badRequest().body(Map.of("error", "Datasource is no longer available"));
        }
        QueryMonitorService.setOrigin("MONITOR", "Replay of entry " + id);
        long start = System.currentTimeMillis();
        try {
            Object[] values = q.getParams() == null ? new Object[0] : q.getParams().toArray();
            var rows = queries.query(ds, q.getQuery(), values);
            long duration = System.currentTimeMillis() - start;
            audit.writeAuditEntry("QUERY_RERUN", "QUERY_LOG", String.valueOf(id),
                    "Query re-executed for the replay (" + duration + " ms)", "SUCCESS",
                    null, null, null, null, auth != null ? auth.getName() : null, null);
            Map<String, Object> response = new LinkedHashMap<>();
            response.put("durationMs", duration);
            response.put("rowCount", rows.size());
            response.put("previousDurationMs", q.getExecutionTime());
            // A few rows suffice: this is about duration and plausibility.
            response.put("sample", rows.size() > 5 ? rows.subList(0, 5) : rows);
            return ResponseEntity.ok(response);
        } catch (Exception e) {
            return ResponseEntity.badRequest().body(Map.of(
                    "error", e.getMessage(),
                    "durationMs", System.currentTimeMillis() - start));
        } finally {
            QueryMonitorService.clearOrigin();
        }
    }

    /** Allow SELECT/WITH only - anything else would change something while reproducing. */
    private String readOnlyAccess(String sql) {
        if (sql == null || sql.isBlank()) {
            return "The entry has no query text";
        }
        String start = sql.replaceAll("^[\\s(]+", "").toUpperCase();
        if (!start.startsWith("SELECT") && !start.startsWith("WITH")) {
            return "Only read queries can be replayed here - this one changes data";
        }
        return null;
    }

    private Map<String, Object> asMap(QueryLog q) {
        Map<String, Object> z = new LinkedHashMap<>();
        z.put("id", q.getId());
        z.put("queryId", q.getQueryId());
        z.put("datasourceId", q.getDataSource() != null ? q.getDataSource().getId() : null);
        z.put("datasourceName", q.getDataSource() != null ? q.getDataSource().getName() : null);
        z.put("sql", q.getQuery());
        z.put("params", q.getParams());
        z.put("fingerprint", q.getFingerprint());
        z.put("origin", q.getOrigin());
        z.put("originDetail", q.getOriginDetail());
        z.put("username", q.getUsername());
        z.put("executedAt", q.getExecutedAt());
        z.put("durationMs", q.getExecutionTime());
        z.put("rowCount", q.getRowCount());
        z.put("status", q.getStatus());
        z.put("cancelled", Boolean.TRUE.equals(q.getCancelled()));
        z.put("errorMessage", q.getErrorMessage());
        z.put("slow", q.getExecutionTime() != null && q.getExecutionTime() >= monitoring.getThresholdMs());
        return z;
    }
}
