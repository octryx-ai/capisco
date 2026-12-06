package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import ai.octryx.capisco.workspace.ownership.WorkspaceUsages;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.*;

/**
 * Global objects in an import: missing ones are created, equal ones assigned, and one that differs here while other
 * workspaces use it is a conflict - kept by default, overwritten only by an administrator, or copied into the target.
 */
@Component
public class GlobalImportConflicts {

    public static final String KEEP = "KEEP";
    public static final String OVERWRITE = "OVERWRITE";
    public static final String COPY = "COPY";

    /** The files after the decisions, the files that became owned by the target, and the conflicts found. */
    record Decisions(Map<String, String> files, Map<String, Long> copiedToWorkspace,
                     List<WorkspaceImportPlan.GlobalConflict> conflicts) {}

    private final JdbcTemplate jdbc;
    private final WorkspaceOwnership ownership;
    private final WorkspaceUsages usages;

    public GlobalImportConflicts(JdbcTemplate jdbc, WorkspaceOwnership ownership, WorkspaceUsages usages) {
        this.jdbc = jdbc;
        this.ownership = ownership;
        this.usages = usages;
    }

    Decisions decide(Map<String, String> files, Set<String> globalPaths, long target, String key,
                     WorkspaceImportPlan.Request request, Map<String, String> remap, List<String> notes) {
        Map<String, String> out = new TreeMap<>(files);
        Map<String, Long> copied = new HashMap<>();
        List<WorkspaceImportPlan.GlobalConflict> conflicts = new ArrayList<>();
        for (String path : files.keySet()) {
            OwnedKind kind = kindOf(path, globalPaths);
            if (kind == null) continue;
            Optional<String> ref = existingGlobal(kind, path, WorkspaceImportPlanner.read(files.get(path)));
            if (ref.isEmpty()) continue;
            List<String> affected = new ArrayList<>();
            for (Long ws : ownership.assignedTo(kind, ref.get()))
                if (ws != target) affected.add(ownership.workspaceName(ws));
            if (affected.isEmpty() || !changed(path, files, request.currentFiles())) continue;
            String decision = request.decisions().getOrDefault(path, KEEP).toUpperCase(Locale.ROOT);
            if (OVERWRITE.equals(decision) && !request.admin()) {
                notes.add(path + ": only an administrator may overwrite a Global object; kept");
                decision = KEEP;
            }
            if (COPY.equals(decision) && !kind.ownable()) {
                notes.add(path + ": " + kind.label().toLowerCase(Locale.ROOT) + " objects stay Global; kept");
                decision = KEEP;
            }
            if (KEEP.equals(decision)) {
                out.remove(path);
                String graph = graphOf(path, files);
                if (graph != null) out.remove(graph);
            } else if (COPY.equals(decision)) {
                copied.put(path, target);
                String uuid = WorkspaceImportPlanner.read(files.get(path)).path("uuid").asText("");
                if (!uuid.isBlank()) remap.put(uuid, WorkspaceImportPlanner.derived(key, uuid));
            }
            conflicts.add(new WorkspaceImportPlan.GlobalConflict(path, kind.name(),
                    ownership.nameOf(kind, ref.get()), affected, decision));
        }
        return new Decisions(out, copied, conflicts);
    }

    /** After the import: every Global object of the bundle and every Global object the target now uses is assigned. */
    public int assign(WorkspaceImportPlan plan, Map<String, String> originalFiles, String user) {
        if (plan.scope() == null || plan.workspaceId() == null) return 0;
        long target = plan.workspaceId();
        int count = 0;
        for (var e : originalFiles.entrySet()) {
            OwnedKind kind = kindOf(e.getKey(), plan.scope().globalPaths());
            if (kind == null) continue;
            Optional<String> ref = existingGlobal(kind, e.getKey(), WorkspaceImportPlanner.read(e.getValue()));
            if (ref.isPresent() && ownership.assign(kind, ref.get(), target, user)) count++;
        }
        for (var used : usages.ofWorkspace(target).entrySet())
            for (String ref : used.getValue()) {
                var owner = ownership.ownerOf(used.getKey(), ref);
                if (owner.isPresent() && owner.get().global() && ownership.assign(used.getKey(), ref, target, user)) count++;
            }
        return count;
    }

    /** The kind of a Global file: infrastructure always, owned kinds when the bundle marks them Global. */
    private OwnedKind kindOf(String path, Set<String> globalPaths) {
        if (path.startsWith("datasources/")) return OwnedKind.DATA_SOURCE;
        if (path.startsWith("service-connections/")) return OwnedKind.SERVICE_CONNECTION;
        if (path.startsWith("environment/")) return OwnedKind.VARIABLE;
        if (path.startsWith("modules/connectors/")) return OwnedKind.CONNECTOR;
        if (!globalPaths.contains(path)) return null;
        return switch (WorkspaceImportPlanner.ownedTable(path)) {
            case "workflows" -> OwnedKind.WORKFLOW;
            case "datasets" -> OwnedKind.DATASET;
            case "mapping_lists" -> OwnedKind.MAPPING_LIST;
            default -> null;
        };
    }

    private Optional<String> existingGlobal(OwnedKind kind, String path, JsonNode content) {
        if (kind == OwnedKind.CONNECTOR) {
            if (!ownership.tableExists(kind.table())) return Optional.empty();
            String ref = path.substring(path.lastIndexOf('/') + 1).replace(".json", "");
            return jdbc.queryForList("SELECT target_ref FROM connector_definition WHERE target_ref = ?", String.class, ref)
                    .stream().findFirst();
        }
        String global = kind.ownable() ? " AND workspace_id IS NULL" : "";
        String uuid = content.path("uuid").asText("");
        if (!uuid.isBlank() && kind != OwnedKind.VARIABLE) {
            List<Long> ids = jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE uuid = ?" + global, Long.class, uuid);
            if (!ids.isEmpty()) return Optional.of(String.valueOf(ids.get(0)));
        }
        String name = content.path("name").asText("");
        if (name.isBlank()) return Optional.empty();
        return jdbc.queryForList("SELECT id FROM " + kind.table() + " WHERE name = ?" + global + " ORDER BY id",
                Long.class, name).stream().findFirst().map(String::valueOf);
    }

    /** Differs from this installation's own export of the same file (and, for a workflow, of its graph). */
    static boolean changed(String path, Map<String, String> incoming, Map<String, String> current) {
        if (!same(incoming.get(path), current.get(path))) return true;
        String graph = graphOf(path, incoming);
        return graph != null && !same(incoming.get(graph), current.get(graph));
    }

    private static boolean same(String a, String b) {
        if (a == null || b == null) return a == null && b == null;
        JsonNode x = WorkspaceImportPlanner.read(a);
        JsonNode y = WorkspaceImportPlanner.read(b);
        if (x instanceof ObjectNode ox) ox.remove(WorkspaceImportPlanner.OWNER_FIELD);
        if (y instanceof ObjectNode oy) oy.remove(WorkspaceImportPlanner.OWNER_FIELD);
        return x.equals(y);
    }

    private static String graphOf(String path, Map<String, String> files) {
        if (!path.startsWith("workflows/") || path.startsWith("workflows/graph/")) return null;
        String graph = "workflows/graph/" + path.substring("workflows/".length());
        return files.containsKey(graph) ? graph : null;
    }
}
