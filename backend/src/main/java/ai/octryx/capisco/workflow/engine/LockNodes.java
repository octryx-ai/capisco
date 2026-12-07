package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.workflow.service.WorkflowValueResolver;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.asString;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toDouble;

/** Lock node: takes a lock and registers its release as a compensation, so it is freed at every exit. */
final class LockNodes {

    private final EngineServices services;

    LockNodes(GraphRunner runner) {
        this.services = runner.services;
    }

    /**
     * Key-value lock on a record field (dataSourceId, table, key; optional ttlSeconds, timeoutMs, retryMs).
     * autoRelease=false lets the lock outlive the flow; storage=database uses a lock row instead.
     */
    NodeOutcome lock(Map<String, Object> configuration, String nodeId, RunState state) {
        if ("database".equalsIgnoreCase(asString(configuration.get("storage")))) {
            return databaseLock(configuration, nodeId, state);
        }
        Map<String, Object> request = new HashMap<>(configuration);
        request.put("mode", "write");
        request.put("operation", "LOCK");
        request.remove("autoRelease");

        Map<String, Object> result = services.keyValueNodeService.execute(request, state.vars);
        if (!Boolean.TRUE.equals(result.get("success"))) {
            return NodeOutcome.fail(result.get("error") != null ? String.valueOf(result.get("error")) : "Lock not obtained");
        }
        state.recordResult(nodeId, Map.of(), result);

        if (!Boolean.FALSE.equals(configuration.get("autoRelease"))) {
            // The resolved key from the result: a loop variable may have changed before cleanup runs.
            Map<String, Object> release = new HashMap<>();
            release.put("dataSourceId", configuration.get("dataSourceId"));
            release.put("table", result.get("table"));
            release.put("key", result.get("key"));
            release.put("lockField", configuration.get("lockField"));
            release.put("mode", "write");
            release.put("operation", "UNLOCK");
            registerRelease(state, nodeId, "keyValueNode", release, "Release the lock (" + result.get("key") + ")",
                    new HashMap<>());
        }
        state.addStep("lockNode", nodeId, "success",
                "Lock taken on " + result.get("key") + " (attempts: " + result.get("attempts") + ")");
        return NodeOutcome.ok();
    }

    /**
     * Lock row in a table, taken through its unique key before the business record exists.
     * Expects table and keyColumns; optional columns, staleAfterSeconds + timestampColumn, autoRelease=false.
     */
    @SuppressWarnings("unchecked")
    private NodeOutcome databaseLock(Map<String, Object> configuration, String nodeId, RunState state) {
        String table = asString(configuration.get("table"));
        Map<String, Object> keyColumns = configuration.get("keyColumns") instanceof Map
                ? (Map<String, Object>) configuration.get("keyColumns") : Map.of();
        if (table == null || table.isBlank() || keyColumns.isEmpty()) {
            return NodeOutcome.fail("The lock needs a table and at least one key column");
        }

        // Resolved now, so the later release frees exactly this key.
        Map<String, Object> key = new LinkedHashMap<>();
        keyColumns.forEach((column, template) -> key.put(column, WorkflowValueResolver.resolve(template, state.vars)));
        for (Map.Entry<String, Object> entry : key.entrySet()) {
            String value = entry.getValue() == null ? "" : String.valueOf(entry.getValue());
            if (value.isBlank() || value.contains("${")) {
                return NodeOutcome.fail("The lock key '" + entry.getKey()
                        + "' could not be determined (" + (value.isBlank() ? "empty" : value) + ")");
            }
        }

        Object dataSource = configuration.get("dataSourceId");
        StringBuilder whereParts = new StringBuilder();
        for (String column : key.keySet()) {
            whereParts.append(whereParts.length() == 0 ? "" : " AND ").append(column).append(" = ?");
        }
        String timeColumn = asString(configuration.get("timestampColumn"));
        takeOverStaleLock(configuration, nodeId, state, table, key, dataSource, whereParts, timeColumn);

        Map<String, Object> extra = configuration.get("columns") instanceof Map
                ? (Map<String, Object>) configuration.get("columns") : Map.of();
        Map<String, Object> columns = new LinkedHashMap<>(key);
        extra.forEach((column, template) -> columns.put(column, WorkflowValueResolver.resolve(template, state.vars)));

        StringBuilder names = new StringBuilder();
        StringBuilder placeholder = new StringBuilder();
        for (String column : columns.keySet()) {
            names.append(names.length() == 0 ? "" : ", ").append(column);
            placeholder.append(placeholder.length() == 0 ? "" : ", ").append("?");
        }
        // The database clock sets the timestamp, the same clock the stale check compares against.
        if (timeColumn != null && !timeColumn.isBlank() && !columns.containsKey(timeColumn)) {
            names.append(", ").append(timeColumn);
            placeholder.append(", now()");
        }

        Map<String, Object> take = new LinkedHashMap<>();
        take.put("dataSourceId", dataSource);
        take.put("mode", "write");
        take.put("query", "INSERT INTO " + table + " (" + names + ") VALUES (" + placeholder + ")");
        take.put("parameters", new ArrayList<>(columns.values()));
        Map<String, Object> result = services.dataQueryNodeService.execute(take, state.vars);
        if (!Boolean.TRUE.equals(result.get("success"))) {
            return NodeOutcome.fail("Lock on " + key.values()
                    + " not obtained - the key is being worked on right now (" + result.get("error") + ")");
        }

        if (!Boolean.FALSE.equals(configuration.get("autoRelease"))) {
            Map<String, Object> release = new LinkedHashMap<>();
            release.put("dataSourceId", dataSource);
            release.put("mode", "write");
            release.put("query", "DELETE FROM " + table + " WHERE " + whereParts);
            release.put("parameters", new ArrayList<>(key.values()));
            registerRelease(state, nodeId, "dataQueryNode", release,
                    "Release the lock (" + table + " " + key.values() + ")", new LinkedHashMap<>());
        }

        Map<String, Object> output = new LinkedHashMap<>();
        output.put("success", true);
        output.put("table", table);
        output.put("key", new LinkedHashMap<>(key));
        state.recordResult(nodeId, Map.of(), output);
        state.addStep("lockNode", nodeId, "success", "Lock taken on " + table + " " + key.values());
        return NodeOutcome.ok();
    }

    /** Removes an orphaned lock older than staleAfterSeconds; only when explicitly configured. */
    private void takeOverStaleLock(Map<String, Object> configuration, String nodeId, RunState state, String table,
                                   Map<String, Object> key, Object dataSource, CharSequence whereParts,
                                   String timeColumn) {
        Object staleAfter = configuration.get("staleAfterSeconds");
        if (staleAfter == null || timeColumn == null || timeColumn.isBlank()) {
            return;
        }
        Map<String, Object> deleteRequest = new LinkedHashMap<>();
        deleteRequest.put("dataSourceId", dataSource);
        deleteRequest.put("mode", "write");
        deleteRequest.put("query", "DELETE FROM " + table + " WHERE " + whereParts
                + " AND " + timeColumn + " < now() - (? || ' seconds')::interval");
        List<Object> values = new ArrayList<>(key.values());
        values.add(staleAfter);
        deleteRequest.put("parameters", values);
        Map<String, Object> previous = services.dataQueryNodeService.execute(deleteRequest, state.vars);
        if (Boolean.TRUE.equals(previous.get("success")) && toDouble(previous.get("updateCount")) > 0) {
            state.addStep("lockNode", nodeId, "warning",
                    "Orphaned lock taken over (older than " + staleAfter + " seconds)");
        }
    }

    private static void registerRelease(RunState state, String nodeId, String nodeType, Map<String, Object> release,
                                        String label, Map<String, Object> entry) {
        entry.put("nodeType", nodeType);
        entry.put("configuration", release);
        entry.put("label", label);
        entry.put("registeredBy", nodeId);
        state.cleanups.push(entry);
    }
}
