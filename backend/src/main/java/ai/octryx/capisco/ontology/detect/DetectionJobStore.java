package ai.octryx.capisco.ontology.detect;

import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Detection runs in the application database, so they survive a restart and every instance answers for them. The
 * instance running a job holds a renewable lease; a job whose lease ran out is marked interrupted on the next read.
 */
@Component
public class DetectionJobStore {

    /** What a lease renewal found: whether this instance still holds the job and whether somebody asked to stop it. */
    public record Renewal(boolean held, boolean cancelRequested) { }

    static final String INTERRUPTED = "Interrupted: the instance running it stopped; the draft was not changed.";
    private static final String COLUMNS = "id, workspace, data_source_id, data_source_name, started_by, started_at, "
            + "state, phase, message, finished_at, queries, tables_read, new_types, new_relations, new_time_events, "
            + "new_taxonomies, new_specializations, cancel_requested";

    private final JdbcTemplate jdbc;
    private volatile boolean ready;

    public DetectionJobStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** Creates the table on first use; {@code running_workspace} is unique, so one run per workspace holds cluster-wide. */
    private void ensure() {
        if (ready) return;
        jdbc.execute("""
            CREATE TABLE IF NOT EXISTS ontology_detection_jobs (
                id                  varchar(36) PRIMARY KEY,
                workspace           varchar(80) NOT NULL,
                running_workspace   varchar(80) UNIQUE,
                data_source_id      bigint,
                data_source_name    varchar(255),
                started_by          varchar(255),
                started_at          timestamp NOT NULL,
                state               varchar(16) NOT NULL,
                phase               varchar(32),
                message             text,
                finished_at         timestamp,
                queries             integer NOT NULL DEFAULT 0,
                tables_read         integer NOT NULL DEFAULT 0,
                new_types           integer NOT NULL DEFAULT 0,
                new_relations       integer NOT NULL DEFAULT 0,
                new_time_events     integer NOT NULL DEFAULT 0,
                new_taxonomies      integer NOT NULL DEFAULT 0,
                new_specializations integer NOT NULL DEFAULT 0,
                cancel_requested    boolean NOT NULL DEFAULT false,
                holder              varchar(64),
                holder_name         varchar(255),
                lease_until         timestamp
            )
            """);
        jdbc.execute("CREATE INDEX IF NOT EXISTS idx_ontology_detection_jobs_workspace "
                + "ON ontology_detection_jobs (workspace, started_at)");
        ready = true;
    }

    /** Records a new running job held by {@code holder}; refused while another run of the workspace is alive. */
    public void insert(DetectionJob job, String holder, String holderName, Instant leaseUntil) {
        ensure();
        expireStale(Instant.now());
        try {
            jdbc.update("INSERT INTO ontology_detection_jobs (id, workspace, running_workspace, data_source_id, "
                            + "data_source_name, started_by, started_at, state, phase, holder, holder_name, lease_until) "
                            + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
                    job.getId(), job.getWorkspace(), job.getWorkspace(), job.getDataSourceId(), job.getDataSourceName(),
                    job.getStartedBy(), ts(job.getStartedAt()), job.getState().name(), job.getPhase(), holder,
                    holderName, ts(leaseUntil));
        } catch (DuplicateKeyException running) {
            throw new IllegalStateException("A detection is already running for this workspace.");
        }
    }

    /** Extends the lease and writes the progress; tells whether the job is still this holder's and wants to stop. */
    public Renewal renew(DetectionJob job, String holder, Instant leaseUntil) {
        ensure();
        int[] c = job.counts();
        int held = jdbc.update("UPDATE ontology_detection_jobs SET phase = ?, queries = ?, tables_read = ?, lease_until = ? "
                + "WHERE id = ? AND holder = ? AND state = 'RUNNING'", job.getPhase(), c[0], c[1], ts(leaseUntil),
                job.getId(), holder);
        List<Boolean> cancel = jdbc.queryForList("SELECT cancel_requested FROM ontology_detection_jobs WHERE id = ?",
                Boolean.class, job.getId());
        return new Renewal(held == 1, !cancel.isEmpty() && Boolean.TRUE.equals(cancel.get(0)));
    }

    /** Writes the end state and frees the workspace for the next run; false when the lease was lost meanwhile. */
    public boolean finish(DetectionJob job, String holder) {
        ensure();
        int[] c = job.counts();
        return jdbc.update("UPDATE ontology_detection_jobs SET state = ?, phase = ?, message = ?, finished_at = ?, "
                        + "queries = ?, tables_read = ?, new_types = ?, new_relations = ?, new_time_events = ?, "
                        + "new_taxonomies = ?, new_specializations = ?, running_workspace = NULL, holder = NULL, "
                        + "holder_name = NULL, lease_until = NULL WHERE id = ? AND holder = ?",
                job.getState().name(), job.getPhase(), job.getMessage(), ts(job.getFinishedAt()), c[0], c[1], c[2],
                c[3], c[4], c[5], c[6], job.getId(), holder) == 1;
    }

    /** Asks the holder, on whichever instance, to stop the run; false when it is not running. */
    public boolean requestCancel(String id) {
        ensure();
        expireStale(Instant.now());
        return jdbc.update("UPDATE ontology_detection_jobs SET cancel_requested = true WHERE id = ? AND state = 'RUNNING'",
                id) == 1;
    }

    public Optional<DetectionJob> find(String id) {
        ensure();
        expireStale(Instant.now());
        return first(jdbc.queryForList("SELECT " + COLUMNS + " FROM ontology_detection_jobs WHERE id = ?", id));
    }

    public Optional<DetectionJob> latest(String workspace) {
        ensure();
        expireStale(Instant.now());
        return first(jdbc.queryForList("SELECT " + COLUMNS + " FROM ontology_detection_jobs WHERE workspace = ? "
                + "ORDER BY started_at DESC LIMIT 1", workspace));
    }

    /** Marks runs whose holder stopped renewing as interrupted, which frees their workspace. */
    int expireStale(Instant now) {
        ensure();
        return jdbc.update("UPDATE ontology_detection_jobs SET state = 'FAILED', phase = 'failed', message = ?, "
                + "finished_at = ?, running_workspace = NULL, holder = NULL, holder_name = NULL, lease_until = NULL "
                + "WHERE state = 'RUNNING' AND lease_until < ?", INTERRUPTED, ts(now), ts(now));
    }

    private static Optional<DetectionJob> first(List<Map<String, Object>> rows) {
        if (rows.isEmpty()) return Optional.empty();
        Map<String, Object> r = rows.get(0);
        DetectionJob job = new DetectionJob(String.valueOf(r.get("id")), String.valueOf(r.get("workspace")),
                r.get("data_source_id") == null ? null : ((Number) r.get("data_source_id")).longValue(),
                (String) r.get("data_source_name"), (String) r.get("started_by"), instant(r.get("started_at")));
        int[] counts = new int[7];
        String[] names = {"queries", "tables_read", "new_types", "new_relations", "new_time_events", "new_taxonomies",
                "new_specializations"};
        for (int i = 0; i < names.length; i++) counts[i] = r.get(names[i]) == null ? 0 : ((Number) r.get(names[i])).intValue();
        job.restore(DetectionJob.State.valueOf(String.valueOf(r.get("state"))), (String) r.get("phase"),
                (String) r.get("message"), instant(r.get("finished_at")), counts, Boolean.TRUE.equals(r.get("cancel_requested")));
        return Optional.of(job);
    }

    private static Timestamp ts(Instant at) {
        return at == null ? null : Timestamp.from(at);
    }

    private static Instant instant(Object value) {
        return value instanceof Timestamp t ? t.toInstant() : null;
    }
}
