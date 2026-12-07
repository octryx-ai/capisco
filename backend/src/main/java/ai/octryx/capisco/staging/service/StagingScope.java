package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;

import java.time.LocalDateTime;
import java.util.ArrayDeque;
import java.util.ArrayList;
import java.util.Deque;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.TreeMap;
import java.util.TreeSet;
import java.util.function.Consumer;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;

/**
 * Narrows a full export to some applications or a workspace and what they reference: their pages and layouts, menu
 * entries, and transitively the pages, workflows, dialogs, reference lists, queries, datasets, data sources, themes,
 * uploaded icons and environment variable registrations named in them.
 */
public final class StagingScope {

    /** Applications by name or slug, and optionally one workspace by key (its applications join the scope). */
    public record Request(Set<String> applications, String workspace) {
        public boolean isEmpty() {
            return applications.isEmpty() && (workspace == null || workspace.isBlank());
        }
    }

    /** Folders whose objects other objects name by uuid. */
    private static final List<String> BY_UUID = List.of("pages", "workflows", "dialogs", "mapping-lists", "queries",
            "action-buttons", "datasources");
    private static final String QUOTE = "\\\\*\"";
    private static final Pattern DATASET = Pattern.compile(
            QUOTE + "(?:dataset|datasetId|datasetName|datasetKey|linkDatasetKey)" + QUOTE + "\\s*:\\s*" + QUOTE + "([^\"\\\\]+)" + QUOTE);
    private static final Pattern DATASOURCE = Pattern.compile(
            QUOTE + "datasourceName" + QUOTE + "\\s*:\\s*" + QUOTE + "([^\"\\\\]+)" + QUOTE);
    /** A grid action button names its workflow as "workflow", a button and an event handler as "workflowName". */
    private static final Pattern WORKFLOW_NAME = Pattern.compile(
            QUOTE + "(?:workflow|workflowName)" + QUOTE + "\\s*:\\s*" + QUOTE + "([^\"\\\\]+)" + QUOTE);
    private static final Pattern VARIABLE = Pattern.compile("\\$\\{([A-Za-z_][A-Za-z0-9_.]*)}");
    private static final Pattern THEME = Pattern.compile("theme:([^\"\\\\]+)");
    /** A workflow's HTTP node or a connector names its service connection. */
    private static final Pattern CONNECTION = Pattern.compile(
            QUOTE + "(?:connection|serviceConnection)" + QUOTE + "\\s*:\\s*" + QUOTE + "([^\"\\\\]+)" + QUOTE);
    private static final Pattern CONNECTOR = Pattern.compile("connector\\.([a-z][a-z0-9-]{0,62})\\.");
    /** A service target policy names the business calendar it counts in. */
    private static final Pattern CALENDAR = Pattern.compile(
            QUOTE + "calendar" + QUOTE + "\\s*:\\s*" + QUOTE + "([^\"\\\\]+)" + QUOTE);

    private StagingScope() {
    }

    /**
     * The files of the scope with a manifest that covers no kind, so a mirroring import of a scoped export never
     * deletes anything in the target.
     */
    public static Map<String, String> select(Map<String, String> files, Request request) {
        Map<String, JsonNode> parsed = new TreeMap<>();
        files.forEach((path, text) -> {
            if (path.endsWith(".json") && !path.equals("manifest.json")) parsed.put(path, read(text));
        });
        Set<String> applications = new TreeSet<>(request.applications());
        Set<String> chosen = new TreeSet<>();
        if (request.workspace() != null && !request.workspace().isBlank()) {
            String path = find(parsed, StagingWorkspaces.FOLDER, "key", request.workspace());
            if (path == null) throw new IllegalArgumentException("Unknown workspace: " + request.workspace());
            chosen.add(path);
            parsed.get(path).path("applications").forEach(app -> applications.add(app.asText()));
        }
        String workspaceKey = request.workspace() == null || request.workspace().isBlank() ? null : request.workspace();
        if (workspaceKey != null) parsed.forEach((path, json) -> {
            if (workspaceKey.equals(json.path(WorkspaceImportPlanner.OWNER_FIELD).asText(null))) chosen.add(path);
        });
        Set<String> appNames = new TreeSet<>();
        for (String application : applications) {
            String path = find(parsed, "applications", "name", application);
            if (path == null) path = find(parsed, "applications", "slug", application);
            if (path == null) throw new IllegalArgumentException("Unknown application: " + application);
            chosen.add(path);
            appNames.add(parsed.get(path).path("name").asText());
        }
        parsed.forEach((path, json) -> {
            String owner = json.path("applicationName").asText("");
            if ((path.startsWith("pages/") || path.startsWith("menu/")) && !path.startsWith("pages/layout/")
                    && appNames.contains(owner)) {
                chosen.add(path);
            }
        });
        addMenuNeighbours(parsed, chosen);
        follow(files, parsed, chosen, workspaceKey);
        Map<String, String> out = new TreeMap<>();
        chosen.forEach(path -> out.put(path, files.get(path)));
        out.put("manifest.json", manifest(out, failedKinds(files.get("manifest.json")), applications, request.workspace()));
        return out;
    }

    /** Includes newly reached files until nothing new is named; a page or workflow brings its layout or graph. */
    private static void follow(Map<String, String> files, Map<String, JsonNode> parsed, Set<String> chosen,
                               String workspaceKey) {
        Map<String, String> uuidOwners = new LinkedHashMap<>();
        parsed.forEach((path, json) -> {
            String folder = StagingExportService.folderOf(path);
            if (BY_UUID.contains(folder) && json.hasNonNull("uuid")) uuidOwners.put(json.get("uuid").asText(), path);
        });
        // An uploaded icon travels with whatever names its key as a quoted value (a layout, a reference list)
        Map<Pattern, String> iconOwners = new LinkedHashMap<>();
        parsed.forEach((path, json) -> {
            if (StagingExportService.folderOf(path).equals(StagingIcons.FOLDER) && json.hasNonNull("key")) {
                iconOwners.put(Pattern.compile(QUOTE + Pattern.quote(json.get("key").asText()) + QUOTE), path);
            }
        });
        Deque<String> queue = new ArrayDeque<>(chosen);
        while (!queue.isEmpty()) {
            String path = queue.poll();
            String text = files.get(path);
            if (text == null) continue;
            // Names that point at nothing in the bundle come back as null, so the set has to take null.
            Set<String> named = new LinkedHashSet<>();
            attachment(path).ifPresent(named::add);
            uuidOwners.forEach((uuid, owner) -> {
                if (text.contains(uuid)) named.add(owner);
            });
            iconOwners.forEach((key, owner) -> {
                if (key.matcher(text).find()) named.add(owner);
            });
            collect(DATASET, text, name -> named.add(findOwned(parsed, "datasets", name, workspaceKey, false)));
            collect(DATASOURCE, text, name -> named.add(find(parsed, "datasources", "name", name)));
            collect(THEME, text, name -> named.add(find(parsed, "themes", "name", name)));
            collect(WORKFLOW_NAME, text, name -> named.add(findOwned(parsed, "workflows", name, workspaceKey, true)));
            collect(CONNECTION, text, name -> named.add(find(parsed, "service-connections", "name", name)));
            collect(CONNECTOR, text, ref -> named.add("modules/connectors/" + ref + ".json"));
            if (path.startsWith(StagingTeamwork.POLICIES + "/")) {
                collect(CALENDAR, text, name -> named.add(find(parsed, "calendars", "name", name)));
            }
            if (path.startsWith("datasources/") || path.startsWith("service-connections/")) {
                collect(VARIABLE, text, name -> named.add(find(parsed, "environment", "name", name)));
            }
            for (String next : named) {
                if (next != null && files.containsKey(next) && chosen.add(next)) queue.add(next);
            }
        }
    }

    /** pages/x.json brings pages/layout/x.json and workflows/x.json its graph, and the other way round. */
    private static Optional<String> attachment(String path) {
        String file = path.substring(path.lastIndexOf('/') + 1);
        if (path.startsWith("pages/layout/")) return Optional.of("pages/" + file);
        if (path.startsWith("workflows/graph/")) return Optional.of("workflows/" + file);
        if (path.startsWith("pages/")) return Optional.of("pages/layout/" + file);
        if (path.startsWith("workflows/")) return Optional.of("workflows/graph/" + file);
        return Optional.empty();
    }

    /** A chosen menu entry brings its parents (so it has a place) and its children (so its group is complete). */
    private static void addMenuNeighbours(Map<String, JsonNode> parsed, Set<String> chosen) {
        Map<String, String> byUuid = new LinkedHashMap<>();
        parsed.forEach((path, json) -> {
            if (path.startsWith("menu/") && json.hasNonNull("uuid")) byUuid.put(json.get("uuid").asText(), path);
        });
        boolean grew = true;
        while (grew) {
            grew = false;
            for (var entry : byUuid.entrySet()) {
                JsonNode json = parsed.get(entry.getValue());
                String parent = byUuid.get(json.path("parentUuid").asText(""));
                if (chosen.contains(entry.getValue()) && parent != null) grew |= chosen.add(parent);
                if (parent != null && chosen.contains(parent) && !json.hasNonNull("applicationName")) {
                    grew |= chosen.add(entry.getValue());
                }
            }
        }
    }

    /** The kinds the full export could not read, so the scoped export still reports them. */
    private static List<String> failedKinds(String manifest) {
        List<String> failed = new ArrayList<>();
        if (manifest != null) read(manifest).path("failed").forEach(kind -> failed.add(kind.asText()));
        return failed;
    }

    private static String manifest(Map<String, String> files, List<String> failed, Set<String> applications,
                                   String workspace) {
        Map<String, Integer> counts = new TreeMap<>();
        files.keySet().forEach(path -> counts.merge(StagingExportService.folderOf(path), 1, Integer::sum));
        Map<String, Object> scope = new TreeMap<>();
        scope.put("applications", applications);
        scope.put("workspace", workspace);
        Map<String, Object> manifest = new TreeMap<>();
        manifest.put("kinds", List.of());
        manifest.put("counts", counts);
        manifest.put("failed", failed);
        manifest.put("scope", scope);
        manifest.put("exportedAt", LocalDateTime.now().toString());
        try {
            return MAPPER.writeValueAsString(manifest);
        } catch (Exception e) {
            throw new IllegalStateException("Table of contents not written: " + e.getMessage(), e);
        }
    }

    private static String find(Map<String, JsonNode> parsed, String folder, String field, String value) {
        for (var entry : parsed.entrySet()) {
            if (StagingExportService.folderOf(entry.getKey()).equals(folder)
                    && value.equals(entry.getValue().path(field).asText(""))) {
                return entry.getKey();
            }
        }
        return null;
    }

    /** By name: the workspace's own object first, then a Global one; any match when no workspace is asked for. */
    private static String findOwned(Map<String, JsonNode> parsed, String folder, String name, String owner,
                                    boolean ignoreCase) {
        String global = null;
        String any = null;
        for (var entry : parsed.entrySet()) {
            if (!StagingExportService.folderOf(entry.getKey()).equals(folder)) continue;
            String here = entry.getValue().path("name").asText("");
            if (!(ignoreCase ? name.equalsIgnoreCase(here) : name.equals(here))) continue;
            JsonNode ownerNode = entry.getValue().path(WorkspaceImportPlanner.OWNER_FIELD);
            if (owner != null && owner.equals(ownerNode.asText(null))) return entry.getKey();
            if (ownerNode.isMissingNode() || ownerNode.isNull()) global = global == null ? entry.getKey() : global;
            any = any == null ? entry.getKey() : any;
        }
        return global != null ? global : owner == null ? any : null;
    }

    private static void collect(Pattern pattern, String text, Consumer<String> sink) {
        Matcher m = pattern.matcher(text);
        while (m.find()) sink.accept(m.group(1));
    }

    private static JsonNode read(String text) {
        try {
            return MAPPER.readTree(text);
        } catch (Exception e) {
            return MAPPER.createObjectNode();
        }
    }
}
