package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.ReferenceScanner;
import ai.octryx.capisco.workspace.ownership.WorkspaceReferenceRules;
import ai.octryx.capisco.workspace.ownership.WorkspaceRuleViolation;
import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * What a workspace owner who is not an administrator may import: the workspace's own applications, pages, menu
 * entries, workflows, datasets, mapping lists and ontology. Global objects and platform settings stay as they are
 * here, and nothing may name another workspace's objects or unassigned Global ones.
 */
@Component
public class WorkspaceOwnerImport {

    private static final Set<String> FOLDERS = Set.of("applications", "pages", "menu", "workflows", "datasets",
            "mapping-lists", StagingOntology.FOLDER);
    private static final Pattern UUID = Pattern.compile(
            "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}");
    private static final Map<OwnedKind, String> NAMED_FOLDERS = Map.of(OwnedKind.WORKFLOW, "workflows",
            OwnedKind.DATASET, "datasets", OwnedKind.MAPPING_LIST, "mapping-lists");

    private final JdbcTemplate jdbc;
    private final WorkspaceReferenceRules references;

    public WorkspaceOwnerImport(JdbcTemplate jdbc, WorkspaceReferenceRules references) {
        this.jdbc = jdbc;
        this.references = references;
    }

    /** The files an owner may import into the workspace; what is left out is named in {@code notes}. */
    public Map<String, String> restrict(Map<String, String> files, String workspaceKey, List<String> notes) {
        Map<String, String> kept = new TreeMap<>();
        Map<String, Integer> leftOut = new TreeMap<>();
        Set<String> droppedUuids = new HashSet<>();
        for (var e : files.entrySet()) {
            String path = e.getKey();
            String folder = path.contains("/") ? path.substring(0, path.indexOf('/')) : "";
            boolean ownWorkspaceFile = path.equals(StagingWorkspaces.FOLDER + "/" + ExportKinds.fileName(workspaceKey) + ".json");
            if (path.equals("manifest.json") || ownWorkspaceFile) kept.put(path, e.getValue());
            else if (!FOLDERS.contains(folder)) leftOut.merge(folder.isEmpty() ? path : folder, 1, Integer::sum);
            else if (folder.equals(StagingOntology.FOLDER) && isGlobal(e.getValue()))
                leftOut.merge("the Global ontology", 1, Integer::sum);
            else if (WorkspaceImportPlanner.ownedTable(path) != null && isGlobal(e.getValue())) {
                leftOut.merge("Global " + folder, 1, Integer::sum);
                droppedUuids.add(WorkspaceImportPlanner.read(e.getValue()).path("uuid").asText(""));
            } else kept.put(path, e.getValue());
        }
        kept.keySet().removeIf(path -> path.startsWith("workflows/graph/") && droppedUuids.stream()
                .anyMatch(uuid -> !uuid.isEmpty() && path.contains(uuid)));
        requireOwnApplications(kept, workspaceKey);
        keepEntriesOfImportedApplications(kept, workspaceKey, leftOut);
        leftOut.forEach((what, count) -> notes.add(count + " file(s) of " + what
                + " left out: only an administrator imports these; the version here stays"));
        return kept;
    }

    /** Refuses the plan when an imported object names another workspace's object or an unassigned Global one. */
    public void requireAllowedReferences(WorkspaceImportPlan plan) {
        if (plan.workspaceId() == null) return;
        Map<OwnedKind, Set<String>> bundleNames = bundleNames(plan.files());
        Set<ReferenceScanner.Reference> refs = new LinkedHashSet<>();
        for (var e : plan.files().entrySet()) {
            if (e.getKey().startsWith(StagingWorkspaces.FOLDER + "/") || e.getKey().equals("manifest.json")) continue;
            for (ReferenceScanner.Reference ref : ReferenceScanner.inGraph(e.getValue())) refs.addAll(byId(ref, bundleNames));
            refs.addAll(byUuid(e.getValue()));
        }
        references.requireAllowed(refs, plan.workspaceId(), "This import");
    }

    private void requireOwnApplications(Map<String, String> files, String workspaceKey) {
        List<String> foreign = new ArrayList<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith("applications/")) continue;
            String name = WorkspaceImportPlanner.read(e.getValue()).path("name").asText("");
            List<String> elsewhere = jdbc.queryForList("SELECT coalesce(w.name, '') FROM applications a "
                    + "LEFT JOIN workspace_applications wa ON wa.application_id = a.id "
                    + "LEFT JOIN workspaces w ON w.id = wa.workspace_id WHERE a.name = ? "
                    + "AND (w.workspace_key IS NULL OR w.workspace_key <> ?)", String.class, name, workspaceKey);
            if (!elsewhere.isEmpty()) foreign.add("Application \"" + name + "\" belongs to "
                    + (elsewhere.get(0).isEmpty() ? "no workspace" : "workspace \"" + elsewhere.get(0) + "\""));
        }
        if (!foreign.isEmpty()) throw new WorkspaceRuleViolation("foreignApplication",
                String.join("; ", foreign) + ". Rename it in the file or ask an administrator to import it.");
    }

    /** Pages and menu entries travel only with an application of this import or of the workspace. */
    private void keepEntriesOfImportedApplications(Map<String, String> files, String workspaceKey,
                                                   Map<String, Integer> leftOut) {
        Set<String> applications = new HashSet<>(jdbc.queryForList("SELECT a.name FROM applications a "
                + "JOIN workspace_applications wa ON wa.application_id = a.id JOIN workspaces w ON w.id = wa.workspace_id "
                + "WHERE w.workspace_key = ?", String.class, workspaceKey));
        files.forEach((path, text) -> {
            if (path.startsWith("applications/")) applications.add(WorkspaceImportPlanner.read(text).path("name").asText(""));
        });
        Set<String> droppedPages = new HashSet<>();
        files.entrySet().removeIf(e -> {
            String path = e.getKey();
            boolean entry = path.startsWith("menu/") || (path.startsWith("pages/") && !path.startsWith("pages/layout/"));
            if (!entry) return false;
            JsonNode content = WorkspaceImportPlanner.read(e.getValue());
            if (applications.contains(content.path("applicationName").asText(""))) return false;
            leftOut.merge("pages and menu entries without an application of this workspace", 1, Integer::sum);
            if (path.startsWith("pages/")) droppedPages.add(content.path("uuid").asText(""));
            return true;
        });
        files.keySet().removeIf(path -> path.startsWith("pages/layout/") && droppedPages.stream()
                .anyMatch(uuid -> !uuid.isEmpty() && path.contains(uuid)));
    }

    /** A reference by name of an object the bundle brings along is fine; other names are checked by id. */
    private List<ReferenceScanner.Reference> byId(ReferenceScanner.Reference ref, Map<OwnedKind, Set<String>> bundleNames) {
        if (!ref.byName()) return List.of(ref);
        if (bundleNames.getOrDefault(ref.kind(), Set.of()).contains(ref.value().toLowerCase(Locale.ROOT)))
            return List.of();
        if (ref.kind().ownable()) return List.of(ref);
        return jdbc.queryForList("SELECT CAST(" + ref.kind().keyColumn() + " AS VARCHAR(255)) FROM " + ref.kind().table()
                + " WHERE name = ?", String.class, ref.value()).stream()
                .map(id -> new ReferenceScanner.Reference(ref.kind(), id, false)).toList();
    }

    /** Uuids naming objects that exist here, as id references. */
    private List<ReferenceScanner.Reference> byUuid(String text) {
        List<ReferenceScanner.Reference> out = new ArrayList<>();
        Matcher m = UUID.matcher(text);
        Set<String> seen = new HashSet<>();
        while (m.find()) {
            if (!seen.add(m.group())) continue;
            for (OwnedKind kind : List.of(OwnedKind.WORKFLOW, OwnedKind.DATASET, OwnedKind.MAPPING_LIST,
                    OwnedKind.DATA_SOURCE, OwnedKind.SERVICE_CONNECTION))
                jdbc.queryForList("SELECT CAST(id AS VARCHAR(20)) FROM " + kind.table() + " WHERE uuid = ?",
                        String.class, m.group()).forEach(id -> out.add(new ReferenceScanner.Reference(kind, id, false)));
        }
        return out;
    }

    private static Map<OwnedKind, Set<String>> bundleNames(Map<String, String> files) {
        Map<OwnedKind, Set<String>> out = new EnumMap<>(OwnedKind.class);
        NAMED_FOLDERS.forEach((kind, folder) -> {
            Set<String> names = new HashSet<>();
            files.forEach((path, text) -> {
                if (path.startsWith(folder + "/") && WorkspaceImportPlanner.ownedTable(path) != null)
                    names.add(WorkspaceImportPlanner.read(text).path("name").asText("").toLowerCase(Locale.ROOT));
            });
            out.put(kind, names);
        });
        return out;
    }

    private static boolean isGlobal(String text) {
        JsonNode content = WorkspaceImportPlanner.read(text);
        return content.has(WorkspaceImportPlanner.OWNER_FIELD) && content.get(WorkspaceImportPlanner.OWNER_FIELD).isNull();
    }
}
