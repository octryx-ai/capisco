package ai.octryx.capisco.querymonitor.service;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.repository.QueryLogRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.sql.Statement;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Observation of the queries against foreign data sources: what runs, cancel it, reproduce it.
 * Only slow or failed queries are written; everything else is just counted.
 */
@Service
public class QueryMonitorService {

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.InstanceRole instanceRole;

    /** Whether scheduled work belongs to this process; true when the role is unknown (single instance, tests). */
    private boolean runsJobs() {
        return instanceRole == null || instanceRole.runsJobs();
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.instance.TaskLease taskLease;

    /** Runs the work once across the cluster via the task lease; directly when there is no lease service. */
    private void once(String task, long everySeconds, Runnable work) {
        if (!runsJobs()) {
            return;
        }
        if (taskLease == null) {
            work.run();
            return;
        }
        taskLease.runExclusively(task, everySeconds, work);
    }

    private static final Logger logger = LoggerFactory.getLogger(QueryMonitorService.class);

    /** Where the call came from. */
    public record Origin(String kind, String detail) {
        public static final Origin UNKNOWN_ORIGIN = new Origin("UNKNOWN", null);
    }

    /** The origin hangs on the thread so the methods between page and driver need not pass it on. */
    private static final ThreadLocal<Origin> ORIGIN = new ThreadLocal<>();

    /** Origin kind of a page check, so its queries are not mistaken for user traffic. */
    public static final String ORIGIN_PAGE_CHECK = "PAGE_CHECK";

    public static void setOrigin(String kind, String detail) {
        ORIGIN.set(new Origin(kind, detail));
    }

    /** The origin hanging on the thread, or null. */
    public static Origin origin() {
        return ORIGIN.get();
    }

    public static void clearOrigin() {
        ORIGIN.remove();
    }

    /** A query that is running right now. */
    public static final class Running {
        public final String id = UUID.randomUUID().toString();
        public final Long datasourceId;
        public final String datasourceName;
        public final String sql;
        public final List<Object> params;
        public final Origin origin;
        public final String username;
        public final Instant start = Instant.now();
        public final long startNanos = System.nanoTime();
        volatile Statement statement;
        volatile boolean cancelled;

        Running(Long datasourceId, String datasourceName, String sql, List<Object> params,
                 Origin origin, String username) {
            this.datasourceId = datasourceId;
            this.datasourceName = datasourceName;
            this.sql = sql;
            this.params = params;
            this.origin = origin;
            this.username = username;
        }

        public long durationMs() {
            return (System.nanoTime() - startNanos) / 1_000_000;
        }
    }

    private final TraceService tracing;
    private final QueryLogRepository repository;
    private final DataSourceRepository dataSources;
    private final TransactionTemplate txn;
    private final Map<String, Running> running = new ConcurrentHashMap<>();
    private final AtomicLong total = new AtomicLong();
    private final AtomicLong notable = new AtomicLong();

    @Value("${app.querymonitor.slow-ms:1000}")
    private long thresholdMs;

    @Value("${app.querymonitor.keep-days:14}")
    private int retentionDays;

    public QueryMonitorService(QueryLogRepository repository,
                               DataSourceRepository dataSources,
                               TraceService tracing,
                               PlatformTransactionManager transactionManagement) {
        this.tracing = tracing;
        this.repository = repository;
        this.dataSources = dataSources;
        this.txn = new TransactionTemplate(transactionManagement);
        this.txn.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public long getThresholdMs() {
        return thresholdMs;
    }

    public Running start(Long datasourceId, String datasourceName, String sql, Object[] params) {
        Origin h = ORIGIN.get();
        if (h == null) {
            h = fromTheCallPath();
        }
        Running l = new Running(datasourceId, datasourceName, sql,
                params == null ? List.of() : Arrays.asList(params),
                h, currentUser());
        running.put(l.id, l);
        // A child span in the trace shows which call the query belonged to.
        tracing.open(shorten(sql), TraceService.Kind.SQL);
        return l;
    }

    /** Supply the JDBC statement once it exists; only then can the query be cancelled. */
    public void noteStatement(Running l, Statement statement) {
        if (l != null) {
            l.statement = statement;
        }
    }

    public void finish(Running l, Integer rows, Throwable error) {
        if (l == null) {
            return;
        }
        tracing.close(error != null ? "error" : (rows != null ? rows + " rows" : null));
        running.remove(l.id);
        long duration = l.durationMs();
        total.incrementAndGet();

        if (error != null || l.cancelled || duration >= thresholdMs) {
            notable.incrementAndGet();
        }
        try {
            write(l, duration, rows, error);
        } catch (Exception e) {
            // The observation must not make the observed operation fail.
            logger.warn("The query could not be logged: {}", e.getMessage());
        }
    }

    // A transaction template, because @Transactional does not apply to the self-call from finish().
    private void write(Running l, long duration, Integer rows, Throwable error) {
        txn.execute(status -> {
            QueryLog entry = new QueryLog();
            entry.setQueryId(l.id);
            // A reference, not a load: the data source is mandatory on the entity.
            if (l.datasourceId != null) {
                entry.setDataSource(dataSources.getReferenceById(l.datasourceId));
            }
            entry.setQuery(l.sql);
            entry.setParams(new ArrayList<>(l.params));
            entry.setFingerprint(fingerprint(l.sql));
            entry.setOrigin(l.origin.kind());
            entry.setOriginDetail(l.origin.detail());
            entry.setUsername(l.username);
            entry.setExecutionTime(duration);
            entry.setRowCount(rows);
            entry.setCancelled(l.cancelled);
            entry.setStatus(l.cancelled ? "CANCELLED" : (error == null ? "SUCCESS" : "ERROR"));
            if (error != null) {
                String m = error.getMessage();
                entry.setErrorMessage(m != null && m.length() > 4000 ? m.substring(0, 4000) : m);
            }
            return repository.save(entry);
        });
    }

    public Collection<Running> running() {
        return running.values();
    }

    /** Cancellation over the JDBC statement, the only way that works for every database. */
    public boolean cancel(String id) {
        Running l = running.get(id);
        if (l == null) {
            return false;
        }
        l.cancelled = true;
        Statement s = l.statement;
        if (s == null) {
            // Still in front of the driver: cannot be stopped, so do not feign success.
            return false;
        }
        try {
            s.cancel();
            logger.info("Query {} cancelled (had run {} ms)", id, l.durationMs());
            return true;
        } catch (Exception e) {
            logger.warn("Query {} could not be cancelled: {}", id, e.getMessage());
            return false;
        }
    }

    public Map<String, Object> overview(int hours) {
        LocalDateTime since = LocalDateTime.now().minusHours(hours);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("running", running.size());
        m.put("slowMs", thresholdMs);
        m.put("recorded", repository.count(since));
        m.put("slow", repository.countSlow(since, thresholdMs));
        m.put("failed", repository.countErrors(since));
        m.put("slowestMs", repository.slowest(since));
        m.put("totalSinceStart", total.get());
        m.put("notableSinceStart", notable.get());
        return m;
    }

    /** Query text without values and formatting, so the same query with other values groups together. */
    public static String fingerprint(String sql) {
        if (sql == null) {
            return null;
        }
        String s = sql.replaceAll("'[^']*'", "?")
                .replaceAll("\\b\\d+\\b", "?")
                .replaceAll("\\s+", " ")
                .trim()
                .toLowerCase();
        return s.length() > 64 ? Integer.toHexString(s.hashCode()) + "-" + s.substring(0, 40) : s;
    }

    /** Origin from the call path when nobody set one: the first own frame outside the monitor. */
    private Origin fromTheCallPath() {
        for (StackTraceElement r : Thread.currentThread().getStackTrace()) {
            String k = r.getClassName();
            if (!k.startsWith("ai.octryx")) continue;
            if (k.contains(".querymonitor.")) continue;
            String shorten = k.substring(k.lastIndexOf('.') + 1);
            return new Origin("CODE", shorten + "." + r.getMethodName());
        }
        return Origin.UNKNOWN_ORIGIN;
    }

    /** Short form of the query for the label in the timeline. */
    private static String shorten(String sql) {
        if (sql == null) return "SQL";
        String e = sql.replaceAll("\\s+", " ").trim();
        return "SQL " + (e.length() > 60 ? e.substring(0, 60) + "..." : e);
    }

    private String currentUser() {
        try {
            var auth = SecurityContextHolder.getContext().getAuthentication();
            return auth != null ? auth.getName() : null;
        } catch (Exception e) {
            return null;
        }
    }

    /** No timer: the housekeeping rule "query-logs" sweeps this table; kept callable for direct callers and tests. */
    @Transactional
    public void purge() {
        once("QueryMonitorService.purge", 86400L, this::purgeNow);
    }

    /** The work itself. Called only by the pod that won the lease. */
    void purgeNow() {
        int path = repository.deleteOlderThan(LocalDateTime.now().minusDays(retentionDays));
        if (path > 0) {
            logger.info("Query log: {} entries older than {} days removed", path, retentionDays);
        }
    }
}
