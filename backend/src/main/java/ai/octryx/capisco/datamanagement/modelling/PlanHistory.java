package ai.octryx.capisco.datamanagement.modelling;

import jakarta.persistence.EntityManager;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Lists the stored plans of a model and the runs of a plan for review screens. */
final class PlanHistory {

    private PlanHistory() {
    }

    /** The runs of a plan, newest first, with their steps. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> runs(EntityManager entityManager, PlanJson json,
                                          String planUuid) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT id, outcome, started_at, finished_at, actor, note
              FROM schema_model_run WHERE plan_uuid = :plan ORDER BY started_at DESC
            """).setParameter("plan", planUuid).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> run = new LinkedHashMap<>();
            long id = ((Number) row[0]).longValue();
            run.put("run", id);
            run.put("outcome", row[1]);
            run.put("startedAt", row[2]);
            run.put("finishedAt", row[3]);
            run.put("actor", row[4]);
            run.put("note", row[5]);
            run.put("steps", stepsOf(entityManager, json, id));
            out.add(run);
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> stepsOf(EntityManager entityManager,
                                                     PlanJson json, long runId) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT ordinal, action, object_key, outcome, took_ms, error, statements::text
              FROM schema_model_run_step WHERE run_id = :run ORDER BY ordinal
            """).setParameter("run", runId).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> step = new LinkedHashMap<>();
            step.put("ordinal", row[0]);
            step.put("action", row[1]);
            step.put("object", row[2]);
            step.put("outcome", row[3]);
            step.put("tookMs", row[4]);
            step.put("error", row[5]);
            step.put("statements", json.readStrings(String.valueOf(row[6])));
            out.add(step);
        }
        return out;
    }

    /** The plans of a model, newest first. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> plans(EntityManager entityManager, String modelUuid) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT p.uuid, p.datasource_id, d.name, p.schema_name, p.step_count, p.destructive,
                   p.created_by, p.created_at,
                   (SELECT r.outcome FROM schema_model_run r WHERE r.plan_uuid = p.uuid
                     ORDER BY r.started_at DESC LIMIT 1) AS last_outcome
              FROM schema_model_plan p
              LEFT JOIN datasources d ON d.id = p.datasource_id
             WHERE p.model_uuid = :model ORDER BY p.created_at DESC
            """).setParameter("model", modelUuid).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> plan = new LinkedHashMap<>();
            plan.put("uuid", row[0]);
            plan.put("dataSourceId", row[1]);
            plan.put("dataSource", row[2]);
            plan.put("schema", row[3]);
            plan.put("steps", row[4]);
            plan.put("destructive", row[5]);
            plan.put("createdBy", row[6]);
            plan.put("createdAt", row[7]);
            plan.put("lastOutcome", row[8] == null ? "NEVER_APPLIED" : row[8]);
            out.add(plan);
        }
        return out;
    }
}
