package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.nio.charset.StandardCharsets;
import java.util.*;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;

/**
 * Plans an import into one workspace: picks the target (named, or the bundle's only workspace), gives each owned
 * file its owner and replaces uuids that belong to another workspace's object, so that workspace stays untouched.
 */
@Component
public class WorkspaceImportPlanner {

    static final String OWNER_FIELD = "ownerWorkspace";
    private static final Map<String, String> OWNED_FOLDERS = Map.of(
            "workflows", "workflows", "datasets", "datasets", "mapping-lists", "mapping_lists");

    private final JdbcTemplate jdbc;
    private final GlobalImportConflicts globals;

    public WorkspaceImportPlanner(JdbcTemplate jdbc, GlobalImportConflicts globals) {
        this.jdbc = jdbc;
        this.globals = globals;
    }

    /** The plan; {@code dryRun} never writes (a missing workspace is only announced). */
    public WorkspaceImportPlan plan(Map<String, String> files, WorkspaceImportPlan.Request request, boolean dryRun) {
        String key = targetKey(files, request.workspaceKey());
        if (key == null) return WorkspaceImportPlan.unscoped(files);
        List<Long> found = jdbc.queryForList("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class, key);
        boolean creates = found.isEmpty();
        Long target = creates ? (dryRun ? -1L : createWorkspace(key, files)) : found.get(0);

        Map<String, String> out = new TreeMap<>(files);
        Map<String, Long> owners = new HashMap<>();
        Set<String> globalPaths = new TreeSet<>();
        List<String> notes = new ArrayList<>();
        for (var e : files.entrySet()) {
            String table = ownedTable(e.getKey());
            if (table == null) continue;
            JsonNode content = read(e.getValue());
            if (content.has(OWNER_FIELD) && content.get(OWNER_FIELD).isNull()) globalPaths.add(e.getKey());
            else owners.put(e.getKey(), target);
        }
        Map<String, String> remap = new LinkedHashMap<>();
        for (String path : owners.keySet()) planOwned(path, read(files.get(path)), key, target, remap, notes);
        planPagesAndMenus(files, key, target, remap);
        GlobalImportConflicts.Decisions decided = globals.decide(out, globalPaths, target, key, request, remap, notes);
        owners.putAll(decided.copiedToWorkspace());
        globalPaths.removeAll(decided.copiedToWorkspace().keySet());
        out = rewrite(decided.files(), remap);
        Map<String, Long> remappedOwners = new HashMap<>();
        owners.forEach((path, owner) -> remappedOwners.put(rewritePath(path, remap), owner));
        Set<String> remappedGlobals = new TreeSet<>();
        globalPaths.forEach(path -> remappedGlobals.add(rewritePath(path, remap)));
        ImportOwnerScope scope = new ImportOwnerScope(target, remappedOwners, remappedGlobals);
        return new WorkspaceImportPlan(creates && dryRun ? null : target, key, creates, out, scope,
                decided.conflicts(), notes);
    }

    /** The bundle's only workspace when none is named; several or none mean an import without a workspace. */
    static String targetKey(Map<String, String> files, String requested) {
        if (requested != null && !requested.isBlank()) return requested.trim();
        List<String> keys = new ArrayList<>();
        files.forEach((path, text) -> {
            if (path.startsWith(StagingWorkspaces.FOLDER + "/")) {
                String key = read(text).path("key").asText("");
                if (!key.isBlank()) keys.add(key);
            }
        });
        return keys.size() == 1 ? keys.get(0) : null;
    }

    /** A uuid another workspace's object carries is replaced, or by the uuid of the target's object of that name. */
    private void planOwned(String path, JsonNode content, String key, long target, Map<String, String> remap,
                           List<String> notes) {
        String table = ownedTable(path);
        String uuid = content.path("uuid").asText("");
        String name = content.path("name").asText("");
        String nameMatch = "workflows".equals(table) ? "lower(name) = lower(?)" : "name = ?";
        String live = "mapping_lists".equals(table) ? " AND is_active = true" : "";
        List<String> sameName = jdbc.queryForList("SELECT uuid FROM " + table + " WHERE " + nameMatch
                + " AND workspace_id = ?" + live + " AND uuid IS NOT NULL ORDER BY id", String.class, name, target);
        if (uuid.isBlank()) return;
        List<Long> owner = jdbc.query("SELECT workspace_id FROM " + table + " WHERE uuid = ?",
                (rs, i) -> (Long) rs.getObject(1, Long.class), uuid);
        boolean ours = !owner.isEmpty() && owner.stream().allMatch(o -> Objects.equals(o, target));
        if (ours) return;
        if (!sameName.isEmpty() && !sameName.get(0).equals(uuid)) remap.put(uuid, sameName.get(0));
        else if (!owner.isEmpty()) {
            remap.put(uuid, derived(key, uuid));
            notes.add(path + ": an object with this identity belongs to another workspace and stays untouched");
        }
    }

    /** Pages and menu entries of another workspace's application keep their uuid; the bundle's get a new one. */
    private void planPagesAndMenus(Map<String, String> files, String key, long target, Map<String, String> remap) {
        for (String path : files.keySet()) {
            boolean page = path.startsWith("pages/") && !path.startsWith("pages/layout/");
            boolean menu = path.startsWith("menu/");
            if (!page && !menu) continue;
            String uuid = read(files.get(path)).path("uuid").asText("");
            if (uuid.isBlank()) continue;
            String table = page ? "appbuilder_page" : "menu_items";
            List<Long> apps = jdbc.query("SELECT application_id FROM " + table + " WHERE uuid = ?",
                    (rs, i) -> (Long) rs.getObject(1, Long.class), uuid);
            if (apps.isEmpty() || apps.get(0) == null) continue;
            List<Long> ws = jdbc.queryForList("SELECT workspace_id FROM workspace_applications WHERE application_id = ?",
                    Long.class, apps.get(0));
            if (!ws.isEmpty() && !ws.contains(target)) remap.put(uuid, derived(key, uuid));
        }
    }

    private long createWorkspace(String key, Map<String, String> files) {
        JsonNode file = MAPPER.createObjectNode();
        for (var e : files.entrySet())
            if (e.getKey().startsWith(StagingWorkspaces.FOLDER + "/") && key.equals(read(e.getValue()).path("key").asText()))
                file = read(e.getValue());
        jdbc.update("INSERT INTO workspaces (workspace_key, name, description, icon, color, sort_order, built_in) "
                        + "VALUES (?, ?, ?, ?, ?, ?, false)", key, file.path("name").asText(key),
                file.hasNonNull("description") ? file.get("description").asText() : null,
                file.path("icon").asText("LayoutGrid"),
                file.path("color").asText(ai.octryx.capisco.workspace.AppWorkspaceRules.COLORS.get(0)),
                file.path("sortOrder").asInt(50));
        return jdbc.queryForObject("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class, key);
    }

    /** Same input, same uuid: importing the bundle again finds what the first import created. */
    static String derived(String workspaceKey, String uuid) {
        return UUID.nameUUIDFromBytes((workspaceKey + ":" + uuid).getBytes(StandardCharsets.UTF_8)).toString();
    }

    static String ownedTable(String path) {
        if (path.startsWith("workflows/graph/")) return null;
        String folder = path.contains("/") ? path.substring(0, path.indexOf('/')) : "";
        return path.chars().filter(c -> c == '/').count() == 1 ? OWNED_FOLDERS.get(folder) : null;
    }

    static Map<String, String> rewrite(Map<String, String> files, Map<String, String> remap) {
        if (remap.isEmpty()) return files;
        Map<String, String> out = new TreeMap<>();
        files.forEach((path, text) -> {
            String fresh = text;
            for (var r : remap.entrySet()) fresh = fresh.replace(r.getKey(), r.getValue());
            out.put(rewritePath(path, remap), fresh);
        });
        return out;
    }

    static String rewritePath(String path, Map<String, String> remap) {
        String out = path;
        for (var r : remap.entrySet()) out = out.replace(r.getKey(), r.getValue());
        return out;
    }

    static JsonNode read(String text) {
        try {
            return text == null ? MAPPER.createObjectNode() : MAPPER.readTree(text);
        } catch (Exception e) {
            return MAPPER.createObjectNode();
        }
    }
}
