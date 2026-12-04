package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;
import ai.octryx.capisco.audit.service.AuditTrailService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.sql.Connection;
import java.sql.SQLException;
import java.sql.Statement;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;

/**
 * Applies a reviewed plan, and refuses whenever it cannot be sure what it applies it to.
 * Fingerprint, approval, confirmation and advisory lock are checked before the first step.
 */
@Service
public class PlanExecutor {

    private static final Logger log = LoggerFactory.getLogger(PlanExecutor.class);

    private final PlanStore plans;
    private final SchemaFingerprint fingerprints;
    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;
    private final AuditTrailService audit;
    private final ai.octryx.capisco.appbuilder.service.ApprovalPolicyService
            approvals;
    private final PlanProgress progress;

    /**
     * How long a statement may wait for its lock before giving up, so a blocked DDL does not queue
     * all traffic behind it.
     */
    @Value("${app.modelling.lock-timeout:3s}")
    private String lockTimeout;

    /** How long a statement may run before the server cancels it; zero means no limit. */
    @Value("${app.modelling.statement-timeout:0}")
    private String statementTimeout;

    public PlanExecutor(PlanStore plans, SchemaFingerprint fingerprints,
                        DataSourceRepository dataSources, DirectQueryService queries,
                        AuditTrailService audit,
                        ai.octryx.capisco.appbuilder.service.ApprovalPolicyService
                                approvals) {
        this.plans = plans;
        this.fingerprints = fingerprints;
        this.dataSources = dataSources;
        this.queries = queries;
        this.audit = audit;
        this.approvals = approvals;
        this.progress = new PlanProgress(plans, dataSources, queries);
    }

    /**
     * @param confirmations the names typed for the destructive steps
     * @param resume whether steps that already succeeded in an earlier run of
     *        this plan should be skipped
     */
    public Map<String, Object> apply(String planUuid, Set<String> confirmations, boolean resume,
                                     String actor, String note) {
        PlanStore.StoredPlan plan = plans.require(planUuid);
        DataSource target = dataSources.findById(plan.dataSourceId()).orElseThrow(
                () -> new IllegalArgumentException("The plan's data source is gone."));

        try {
            PlanGuards.refuseUnapproved(approvals, plan, target);
            PlanGuards.refuseUnconfirmed(plan, confirmations);
            PlanGuards.refuseImpossible(plan);
        } catch (RuntimeException e) {
            // A refusal is audited as well, since it records who tried to do what.
            audit.record("REFUSED", "SCHEMA_PLAN", planUuid, e.getMessage());
            throw e;
        }

        List<Integer> alreadyDone = resume ? plans.doneOrdinals(planUuid) : List.of();
        long runId = plans.startRun(planUuid, actor, note);

        List<Map<String, Object>> applied = new ArrayList<>();
        String outcome = "DONE";
        String failure = null;

        try (Connection connection = queries.connectionsFor(target).getConnection()) {
            connection.setAutoCommit(true);
            /*
             * Set to the plan's search path, so unqualified names in constraint and trigger
             * definitions resolve to the right schema.
             */
            exec(connection, "SET search_path TO " + plan.searchPath());
            /*
             * Records the server process before any work starts, so progress can be read from a
             * second connection.
             */
            plans.recordBackend(runId, backendPid(connection));
            /* Both timeouts set explicitly, independent of server or role defaults. */
            exec(connection, "SET lock_timeout TO '" + lockTimeout + "'");
            exec(connection, "SET statement_timeout TO '" + statementTimeout + "'");
            lock(connection, plan);
            /*
             * From here the lock is held and must be released on every path, before the connection
             * closes.
             */
            try {
                String moved = fingerprintMoved(target, plan);
            if (moved != null) {
                plans.finishRun(runId, "REFUSED", moved);
                audit.record("REFUSED", "SCHEMA_PLAN", planUuid, moved);
                throw new IllegalStateException(moved);
            }

            for (ChangeStep step : plan.steps()) {
                if (alreadyDone.contains(step.ordinal())) {
                    applied.add(Map.of("ordinal", step.ordinal(), "outcome", "SKIPPED",
                            "description", step.description(),
                            "why", "already done in an earlier run of this plan"));
                    continue;
                }
                plans.stepStarted(runId, step);
                long began = System.currentTimeMillis();
                try {
                    runStep(connection, step);
                    long took = System.currentTimeMillis() - began;
                    plans.stepFinished(runId, step.ordinal(), "DONE", took, null);
                    applied.add(Map.of("ordinal", step.ordinal(), "outcome", "DONE",
                            "description", step.description(), "tookMs", took));
                } catch (SQLException | RuntimeException e) {
                    long took = System.currentTimeMillis() - began;
                    failure = e.getMessage();
                    plans.stepFinished(runId, step.ordinal(), "FAILED", took, failure);
                    applied.add(Map.of("ordinal", step.ordinal(), "outcome", "FAILED",
                            "description", step.description(), "error", String.valueOf(failure)));
                    outcome = "FAILED";
                    break;
                }
                }
            } finally {
                /*
                 * Released by hand because the advisory lock is session scoped and pooled sessions
                 * outlive the run.
                 */
                unlock(connection, plan);
            }
        } catch (SQLException e) {
            outcome = "FAILED";
            failure = "The connection to " + target.getName() + " failed: " + e.getMessage();
        } catch (RuntimeException e) {
            /*
             * A refusal after the run row exists must still close the run, or it stays RUNNING for
             * ever.
             */
            outcome = "REFUSED";
            failure = e.getMessage();
            plans.finishRun(runId, outcome, failure);
            throw e;
        }

        plans.finishRun(runId, outcome, failure);
        log.info("Plan {} applied by {}: {}", planUuid, actor, outcome);

        /* Also written to the platform audit trail, not only to the run record. */
        audit.record("APPLY", "SCHEMA_PLAN", planUuid,
                outcome + ": " + applied.stream().filter(s -> "DONE".equals(s.get("outcome")))
                        .count() + " of " + plan.steps().size() + " steps on "
                        + target.getName() + " / " + plan.schema()
                        + (failure == null ? "" : " - " + failure));

        Map<String, Object> body = new LinkedHashMap<>();
        body.put("plan", planUuid);
        body.put("run", runId);
        body.put("outcome", outcome);
        body.put("steps", applied);
        body.put("lockTimeout", lockTimeout);
        body.put("statementTimeout", statementTimeout);
        body.put("message", PlanGuards.message(outcome, applied, failure, plan));
        return body;
    }

    /**
     * Runs one step's statements in one transaction, except CONCURRENTLY statements, which must
     * commit between their own phases.
     */
    private void runStep(Connection connection, ChangeStep step) throws SQLException {
        boolean concurrent = step.statements().stream()
                .anyMatch(sql -> sql.toUpperCase(Locale.ROOT).contains("CONCURRENTLY"));
        if (concurrent || step.statements().size() == 1) {
            for (String sql : step.statements()) {
                exec(connection, sql);
            }
            return;
        }
        connection.setAutoCommit(false);
        try {
            for (String sql : step.statements()) {
                exec(connection, sql);
            }
            connection.commit();
        } catch (SQLException e) {
            connection.rollback();
            throw e;
        } finally {
            connection.setAutoCommit(true);
        }
    }

    /** The target's process id for this connection. */
    private static int backendPid(Connection connection) {
        try (Statement statement = connection.createStatement();
             var result = statement.executeQuery("SELECT pg_backend_pid()")) {
            return result.next() ? result.getInt(1) : 0;
        } catch (SQLException e) {
            // Not worth failing a run over; only progress reporting is lost.
            return 0;
        }
    }

    private void exec(Connection connection, String sql) throws SQLException {
        try (Statement statement = connection.createStatement()) {
            statement.execute(sql);
        }
    }

    /**
     * One writer per schema at a time. A session-level advisory lock, taken on this connection and
     * released when it closes.
     */
    private void lock(Connection connection, PlanStore.StoredPlan plan) throws SQLException {
        try (Statement statement = connection.createStatement();
             var result = statement.executeQuery(
                     "SELECT pg_try_advisory_lock(" + lockKey(plan) + ")")) {
            if (result.next() && !result.getBoolean(1)) {
                throw new IllegalStateException("Another change is being applied to "
                        + plan.schema() + " on this data source right now. Wait for it to"
                        + " finish - two plans applied at once produce an interleaving neither"
                        + " of them describes.");
            }
        }
    }

    /** Gives the advisory lock back, since the pooled session will not. */
    private void unlock(Connection connection, PlanStore.StoredPlan plan) {
        try (Statement statement = connection.createStatement()) {
            statement.execute("SELECT pg_advisory_unlock(" + lockKey(plan) + ")");
        } catch (SQLException e) {
            // Worth a log line, not a failed run.
            log.warn("The advisory lock for {} / {} could not be released: {}",
                    plan.dataSourceId(), plan.schema(), e.getMessage());
        }
    }

    /** One key per data source and schema, so two schemas do not block each other. */
    private static long lockKey(PlanStore.StoredPlan plan) {
        return ("schema-model:" + plan.dataSourceId() + ":" + plan.schema()).hashCode();
    }

    /** Whether the database still looks the way the plan was derived against. */
    private String fingerprintMoved(DataSource target, PlanStore.StoredPlan plan) {
        SchemaFingerprint.Snapshot now = fingerprints.read(target, plan.schema());
        if (now.fingerprint().equals(plan.fingerprint())) {
            return null;
        }
        return "This plan was worked out against a different state of " + target.getName()
                + " / " + plan.schema() + " than the one that is there now. Something changed"
                + " in between - look at the drift report, plan again, and review the new"
                + " plan. Applying steps derived from another starting state is how the wrong"
                + " column gets dropped.";
    }

    /** How far the step that is running has got. Honest about which answers exist. */
    public Map<String, Object> progress(String planUuid) {
        return progress.progress(planUuid);
    }
}
