package ai.octryx.capisco.datamanagement.modelling;

import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import ai.octryx.capisco.datamanagement.datasource.service.DirectQueryService;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reports how far a running plan step has got, read over a second connection to the target. */
final class PlanProgress {

    private final PlanStore plans;
    private final DataSourceRepository dataSources;
    private final DirectQueryService queries;

    PlanProgress(PlanStore plans, DataSourceRepository dataSources, DirectQueryService queries) {
        this.plans = plans;
        this.dataSources = dataSources;
        this.queries = queries;
    }

    /** How far the step that is running has got. Honest about which answers exist. */
    Map<String, Object> progress(String planUuid) {
        PlanStore.StoredPlan plan = plans.require(planUuid);
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("plan", planUuid);

        var running = plans.runningRun(planUuid);
        if (running.isEmpty()) {
            body.put("running", false);
            body.put("message", "Nothing is running for this plan right now.");
            return body;
        }
        long runId = running.get()[0];
        int pid = (int) running.get()[1];
        body.put("running", true);
        body.put("run", runId);
        plans.runningStep(runId).ifPresent(step -> body.put("step", step));

        DataSource target = dataSources.findById(plan.dataSourceId()).orElse(null);
        if (target == null || pid == 0) {
            body.put("message", "The step is running, but this run did not record which server"
                    + " process it uses, so nothing more can be said about it from here.");
            return body;
        }

        List<Map<String, Object>> activity = List.of();
        try {
            activity = queries.query(target, """
                SELECT state, wait_event_type, wait_event,
                       round(extract(epoch FROM (now() - query_start)))::bigint AS running_seconds,
                       left(query, 200) AS query
                  FROM pg_stat_activity WHERE pid = ?
                """, pid);
            if (!activity.isEmpty()) {
                body.put("activity", activity.get(0));
            }

            /* Postgres reports real progress only while an index is being built. */
            List<Map<String, Object>> building = queries.query(target, """
                SELECT phase, blocks_done, blocks_total, tuples_done, tuples_total,
                       partitions_done, partitions_total
                  FROM pg_stat_progress_create_index WHERE pid = ?
                """, pid);
            if (!building.isEmpty()) {
                Map<String, Object> row = building.get(0);
                body.put("indexBuild", row);
                body.put("message", reading(row, activity.isEmpty() ? null : activity.get(0)));
                return body;
            }
        } catch (RuntimeException e) {
            body.put("message", "The step is running; its progress could not be read from the"
                    + " target (" + e.getMessage() + ").");
            return body;
        }

        Object seconds = activity.isEmpty() ? null : activity.get(0).get("running_seconds");
        body.put("message", "Running" + (seconds == null ? "" : " for " + minutes(seconds))
                + ". Postgres reports no progress for this kind of statement, so how far it has"
                + " got is genuinely not knowable - what is known is that it is still working"
                + " and what it is waiting on.");
        return body;
    }

    /** What an index build's own numbers mean, said out loud. */
    private static String reading(Map<String, Object> build, Map<String, Object> activity) {
        Object phase = build.get("phase");
        long done = asLong(build.get("blocks_done"));
        long total = asLong(build.get("blocks_total"));
        String share = total > 0
                ? " - " + Math.round(done * 100.0 / total) + "% of the blocks read"
                : "";
        Object partitionsDone = build.get("partitions_done");
        Object partitionsTotal = build.get("partitions_total");
        String partitions = asLong(partitionsTotal) > 0
                ? ", partition " + partitionsDone + " of " + partitionsTotal : "";
        Object seconds = activity == null ? null : activity.get("running_seconds");
        return "Building the index: " + phase + share + partitions
                + (seconds == null ? "" : ", running for " + minutes(seconds)) + ".";
    }

    private static long asLong(Object value) {
        return value instanceof Number number ? number.longValue() : 0;
    }

    private static String minutes(Object seconds) {
        long s = asLong(seconds);
        if (s < 90) {
            return s + " seconds";
        }
        if (s < 5400) {
            return (s / 60) + " minutes";
        }
        return String.format(java.util.Locale.ROOT, "%.1f hours", s / 3600.0);
    }
}
