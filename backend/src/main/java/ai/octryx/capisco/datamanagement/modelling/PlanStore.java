package ai.octryx.capisco.datamanagement.modelling;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Plans as they were reviewed, and runs as they actually happened. Applying executes the stored
 * steps, never a freshly derived set.
 */
@Service
public class PlanStore {

    private final TransactionTemplate writes;
    private final ai.octryx.capisco.audit.service.AuditTrailService audit;
    private final PlanJson json = new PlanJson();
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    public PlanStore(PlatformTransactionManager transactions,
                     ai.octryx.capisco.audit.service.AuditTrailService audit) {
        this.writes = new TransactionTemplate(transactions);
        this.audit = audit;
    }

    @EventListener(ApplicationReadyEvent.class)
    public void createStore() {
        try {
            ensure();
        } catch (RuntimeException e) {
            org.slf4j.LoggerFactory.getLogger(PlanStore.class)
                    .warn("The plan store could not be created at startup: {}", e.getMessage());
        }
    }

    void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> ModellingTables.createPlanTables(entityManager));
        ready = true;
    }

    /** Keeps a plan so that it can be reviewed, then applied unchanged. */
    @Transactional
    public String save(SchemaDiff.Result plan, long dataSourceId, String modelUuid, String actor,
                       java.util.Collection<SchemaObject> before) {
        ensure();
        if (plan.empty()) {
            throw new IllegalStateException("There is nothing to plan - " + plan.dataSource()
                    + " / " + plan.schema() + " already matches the model.");
        }
        String uuid = UUID.randomUUID().toString();
        entityManager.createNativeQuery("""
            INSERT INTO schema_model_plan (uuid, model_uuid, datasource_id, schema_name,
                    fingerprint, search_path, steps, step_count, destructive, created_by,
                    before_objects)
            VALUES (:uuid, :model, :ds, :schema, :fingerprint, :path, CAST(:steps AS jsonb),
                    :count, :destructive, :actor, CAST(:before AS jsonb))
            """)
            .setParameter("uuid", uuid)
            .setParameter("model", modelUuid)
            .setParameter("ds", dataSourceId)
            .setParameter("schema", plan.schema())
            .setParameter("fingerprint", plan.fingerprint())
            .setParameter("path", plan.searchPath())
            .setParameter("steps", json.write(plan.steps()))
            .setParameter("count", plan.steps().size())
            .setParameter("destructive", plan.steps().stream().anyMatch(ChangeStep::destructive))
            .setParameter("actor", actor)
            .setParameter("before", json.writeObjects(before))
            .executeUpdate();

        // Saving is audited here; applying is audited by the executor.
        audit.record("PLAN", "SCHEMA_PLAN", uuid, plan.steps().size() + " steps against "
                + plan.dataSource() + " / " + plan.schema()
                + (plan.steps().stream().anyMatch(ChangeStep::destructive)
                        ? " - destroys data" : ""));
        return uuid;
    }

    public record StoredPlan(String uuid, String modelUuid, long dataSourceId, String schema,
                             String fingerprint, String searchPath, List<ChangeStep> steps,
                             String createdBy, String approvedBy, String rejectedBy,
                             String decisionNote) {

        public boolean approved() {
            return approvedBy != null && !approvedBy.isBlank();
        }

        public boolean rejected() {
            return rejectedBy != null && !rejectedBy.isBlank();
        }
    }

    /** Records a second person's decision about a plan; the author cannot be that person. */
    @Transactional
    public void decide(String planUuid, boolean approve, String actor, String note) {
        ensure();
        StoredPlan plan = require(planUuid);
        if (actor != null && actor.equals(plan.createdBy())) {
            throw new IllegalStateException("This plan was worked out by " + actor
                    + ", so " + actor + " cannot be the second pair of eyes on it. Somebody else"
                    + " has to look at it - that is the whole of what this gate does.");
        }
        if (plan.approved() || plan.rejected()) {
            throw new IllegalStateException("This plan has already been decided ("
                    + (plan.approved() ? "approved by " + plan.approvedBy()
                            : "rejected by " + plan.rejectedBy()) + ").");
        }
        entityManager.createNativeQuery("""
            UPDATE schema_model_plan
               SET approved_by = :approved, approved_at = :approvedAt,
                   rejected_by = :rejected, rejected_at = :rejectedAt, decision_note = :note
             WHERE uuid = :uuid
            """)
            .setParameter("approved", approve ? actor : null)
            .setParameter("approvedAt", approve ? java.time.LocalDateTime.now() : null)
            .setParameter("rejected", approve ? null : actor)
            .setParameter("rejectedAt", approve ? null : java.time.LocalDateTime.now())
            .setParameter("note", note)
            .setParameter("uuid", planUuid)
            .executeUpdate();

        audit.record(approve ? "APPROVE" : "REJECT", "SCHEMA_PLAN", planUuid,
                (approve ? "Approved by " : "Rejected by ") + actor
                        + (note == null || note.isBlank() ? "" : ": " + note));
    }

    @SuppressWarnings("unchecked")
    public StoredPlan require(String uuid) {
        ensure();
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT uuid, model_uuid, datasource_id, schema_name, fingerprint, search_path,
                   steps::text, created_by, approved_by, rejected_by, decision_note
              FROM schema_model_plan WHERE uuid = :uuid
            """).setParameter("uuid", uuid).getResultList();
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("There is no plan " + uuid + ".");
        }
        Object[] row = rows.get(0);
        return new StoredPlan(String.valueOf(row[0]), String.valueOf(row[1]),
                ((Number) row[2]).longValue(), String.valueOf(row[3]), String.valueOf(row[4]),
                String.valueOf(row[5]), json.read(String.valueOf(row[6])),
                row[7] == null ? null : String.valueOf(row[7]),
                row[8] == null ? null : String.valueOf(row[8]),
                row[9] == null ? null : String.valueOf(row[9]),
                row[10] == null ? null : String.valueOf(row[10]));
    }

    @Transactional
    public long startRun(String planUuid, String actor, String note) {
        ensure();
        Object id = entityManager.createNativeQuery("""
            INSERT INTO schema_model_run (plan_uuid, outcome, actor, note)
            VALUES (:plan, 'RUNNING', :actor, :note) RETURNING id
            """).setParameter("plan", planUuid).setParameter("actor", actor)
            .setParameter("note", note).getSingleResult();
        return ((Number) id).longValue();
    }

    /**
     * Which server process this run uses on the target, so progress can be read from a second
     * connection.
     */
    @Transactional
    public void recordBackend(long runId, int backendPid) {
        entityManager.createNativeQuery(
                "UPDATE schema_model_run SET backend_pid = :pid WHERE id = :id")
                .setParameter("pid", backendPid).setParameter("id", runId).executeUpdate();
    }

    /** The run that is going on right now for this plan, if there is one. */
    @SuppressWarnings("unchecked")
    public java.util.Optional<long[]> runningRun(String planUuid) {
        ensure();
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT id, coalesce(backend_pid, 0) FROM schema_model_run
             WHERE plan_uuid = :plan AND outcome = 'RUNNING'
             ORDER BY started_at DESC LIMIT 1
            """).setParameter("plan", planUuid).getResultList();
        if (rows.isEmpty()) {
            return java.util.Optional.empty();
        }
        Object[] row = rows.get(0);
        return java.util.Optional.of(new long[] {
                ((Number) row[0]).longValue(), ((Number) row[1]).longValue() });
    }

    /** The step that is running in that run, if one is. */
    @SuppressWarnings("unchecked")
    public java.util.Optional<Map<String, Object>> runningStep(long runId) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT ordinal, action, object_key, started_at, statements::text
              FROM schema_model_run_step WHERE run_id = :run AND outcome = 'RUNNING'
             ORDER BY ordinal LIMIT 1
            """).setParameter("run", runId).getResultList();
        if (rows.isEmpty()) {
            return java.util.Optional.empty();
        }
        Object[] row = rows.get(0);
        Map<String, Object> step = new LinkedHashMap<>();
        step.put("ordinal", row[0]);
        step.put("action", row[1]);
        step.put("object", row[2]);
        step.put("startedAt", row[3]);
        step.put("statements", json.readStrings(String.valueOf(row[4])));
        return java.util.Optional.of(step);
    }

    @Transactional
    public void finishRun(long runId, String outcome, String note) {
        entityManager.createNativeQuery("""
            UPDATE schema_model_run SET outcome = :outcome, finished_at = now(),
                   note = coalesce(:note, note)
             WHERE id = :id
            """).setParameter("outcome", outcome).setParameter("note", note)
            .setParameter("id", runId).executeUpdate();
    }

    /** Records a step before it runs, so a crash mid-step leaves a trace. */
    @Transactional
    public void stepStarted(long runId, ChangeStep step) {
        entityManager.createNativeQuery("""
            INSERT INTO schema_model_run_step (run_id, ordinal, action, object_key, statements,
                    outcome)
            VALUES (:run, :ordinal, :action, :object, CAST(:statements AS jsonb), 'RUNNING')
            ON CONFLICT (run_id, ordinal) DO UPDATE SET outcome = 'RUNNING',
                    started_at = now(), finished_at = NULL, error = NULL
            """)
            .setParameter("run", runId).setParameter("ordinal", step.ordinal())
            .setParameter("action", step.action()).setParameter("object", step.objectKey())
            .setParameter("statements", json.writeStrings(step.statements()))
            .executeUpdate();
    }

    @Transactional
    public void stepFinished(long runId, int ordinal, String outcome, long tookMs, String error) {
        entityManager.createNativeQuery("""
            UPDATE schema_model_run_step SET outcome = :outcome, finished_at = now(),
                   took_ms = :took, error = :error
             WHERE run_id = :run AND ordinal = :ordinal
            """).setParameter("outcome", outcome).setParameter("took", tookMs)
            .setParameter("error", error).setParameter("run", runId)
            .setParameter("ordinal", ordinal).executeUpdate();
    }

    /** Which step ordinals of this plan have already succeeded, for a resume. */
    @SuppressWarnings("unchecked")
    public List<Integer> doneOrdinals(String planUuid) {
        ensure();
        List<Number> ordinals = entityManager.createNativeQuery("""
            SELECT DISTINCT s.ordinal FROM schema_model_run_step s
              JOIN schema_model_run r ON r.id = s.run_id
             WHERE r.plan_uuid = :plan AND s.outcome = 'DONE'
             ORDER BY 1
            """).setParameter("plan", planUuid).getResultList();
        return ordinals.stream().map(Number::intValue).toList();
    }

    /** What a plan's steps were touching before it ran, keyed for comparison. */
    @SuppressWarnings("unchecked")
    public Map<String, SchemaObject> before(String planUuid) {
        ensure();
        List<Object> rows = entityManager.createNativeQuery(
                "SELECT coalesce(before_objects::text, '[]') FROM schema_model_plan"
                        + " WHERE uuid = :uuid")
                .setParameter("uuid", planUuid).getResultList();
        return rows.isEmpty() ? new LinkedHashMap<>()
                : json.readObjects(String.valueOf(rows.get(0)));
    }

    /** The runs of a plan, newest first, with their steps. */
    public List<Map<String, Object>> runs(String planUuid) {
        ensure();
        return PlanHistory.runs(entityManager, json, planUuid);
    }

    /** The plans of a model, newest first. */
    public List<Map<String, Object>> plans(String modelUuid) {
        ensure();
        return PlanHistory.plans(entityManager, modelUuid);
    }
}
