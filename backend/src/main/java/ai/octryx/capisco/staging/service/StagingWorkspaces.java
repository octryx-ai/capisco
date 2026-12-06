package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.workspace.AppWorkspaceRules;
import ai.octryx.capisco.workspace.WorkspaceTheme;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.TreeMap;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static ai.octryx.capisco.staging.service.ExportKinds.fileName;

/**
 * Workspaces travel by key with their applications by name, in their order. The built-in administration workspace
 * is seeded by every installation and never travels.
 */
@Service
public class StagingWorkspaces {

    static final String FOLDER = "workspaces";
    private static final String DEFAULT_COLOR = AppWorkspaceRules.COLORS.get(0);
    private static final Logger logger = LoggerFactory.getLogger(StagingWorkspaces.class);

    private final JdbcTemplate jdbc;

    public StagingWorkspaces(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** One file per workspace: workspaces/&lt;key&gt;.json. */
    void collect(Map<String, String> files, Set<String> failed) {
        try {
            for (Map<String, Object> row : jdbc.queryForList("SELECT id, workspace_key, name, description, icon, color, "
                    + "sort_order, start_path, theme FROM workspaces WHERE NOT built_in ORDER BY workspace_key")) {
                Map<String, Object> object = new TreeMap<>();
                object.put("key", row.get("workspace_key"));
                object.put("name", row.get("name"));
                object.put("description", row.get("description"));
                object.put("icon", row.get("icon"));
                object.put("color", row.get("color"));
                object.put("sortOrder", ((Number) row.get("sort_order")).intValue());
                object.put("startPath", stablePath((String) row.get("start_path")));
                Map<String, String> theme = WorkspaceTheme.read((String) row.get("theme"));
                if (!theme.isEmpty()) object.put("theme", theme);
                object.put("applications", applicationNames(((Number) row.get("id")).longValue()));
                files.put(FOLDER + "/" + fileName(row.get("workspace_key")) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add(FOLDER);
            logger.warn("Workspaces not exported: {}", e.getMessage());
        }
    }

    /** Creates or updates the workspace of the same key; applications missing here are named in the hints. */
    String apply(JsonNode content, List<String> hints) {
        String key = text(content, "key");
        String name = text(content, "name");
        if (key == null || name == null) return "skipped";
        List<Map<String, Object>> present = jdbc.queryForList(
                "SELECT id, built_in FROM workspaces WHERE workspace_key = ?", key);
        if (!present.isEmpty() && Boolean.TRUE.equals(present.get(0).get("built_in"))) return "skipped";
        List<Long> applicationIds = new ArrayList<>();
        Long self = present.isEmpty() ? null : ((Number) present.get(0).get("id")).longValue();
        for (JsonNode app : content.path("applications")) {
            List<Long> ids = applicationsNamed(app.asText(), self);
            if (ids.isEmpty()) hints.add(FOLDER + "/" + key + ".json: application '" + app.asText() + "' is not here");
            else applicationIds.add(ids.get(0));
        }
        Object[] values = {name, text(content, "description"), textOr(content, "icon", "LayoutGrid"),
                textOr(content, "color", DEFAULT_COLOR), content.path("sortOrder").asInt(50), startPath(content), theme(content)};
        Set<String> unknownPages = LayoutReferences.unknownAppbuilderPages((String) values[5], Map.of());
        if (!unknownPages.isEmpty()) {
            hints.add(FOLDER + "/" + key + ".json: start path routes to a page not found here " + unknownPages);
        }
        if (present.isEmpty()) {
            jdbc.update("INSERT INTO workspaces (workspace_key, name, description, icon, color, sort_order, start_path, "
                    + "theme, built_in) VALUES (?, ?, ?, ?, ?, ?, ?, ?, false)",
                    key, values[0], values[1], values[2], values[3], values[4], values[5], values[6]);
            Long id = jdbc.queryForObject("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class, key);
            writeApplications(id, applicationIds);
            return "created";
        }
        long id = ((Number) present.get(0).get("id")).longValue();
        if (differences(id, content, applicationIds).isEmpty()) return "unchanged";
        jdbc.update("UPDATE workspaces SET name = ?, description = ?, icon = ?, color = ?, sort_order = ?, start_path = ?, "
                + "theme = ? WHERE id = ?", values[0], values[1], values[2], values[3], values[4], values[5], values[6], id);
        writeApplications(id, applicationIds);
        return "changed";
    }

    /** What an import of this file would change here, for the preview. */
    StagingImportService.Difference compare(JsonNode content) {
        String key = text(content, "key");
        String name = text(content, "name");
        List<Long> ids = jdbc.queryForList("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class, key);
        if (ids.isEmpty()) return new StagingImportService.Difference(FOLDER, key, name, "new", List.of(), "willCreate");
        List<Long> applicationIds = new ArrayList<>();
        for (JsonNode app : content.path("applications")) {
            applicationIds.addAll(applicationsNamed(app.asText(), ids.get(0)).stream().limit(1).toList());
        }
        List<String> differing = differences(ids.get(0), content, applicationIds);
        return new StagingImportService.Difference(FOLDER, key, name,
                differing.isEmpty() ? "unchanged" : "changed", differing, "");
    }

    private List<String> differences(long id, JsonNode content, List<Long> applicationIds) {
        Map<String, Object> here = jdbc.queryForMap(
                "SELECT name, description, icon, color, sort_order, start_path, theme FROM workspaces WHERE id = ?", id);
        here.put("theme", WorkspaceTheme.write(WorkspaceTheme.read((String) here.get("theme"))));
        Map<String, Object> wanted = new LinkedHashMap<>();
        wanted.put("name", text(content, "name"));
        wanted.put("description", text(content, "description"));
        wanted.put("icon", textOr(content, "icon", "LayoutGrid"));
        wanted.put("color", textOr(content, "color", DEFAULT_COLOR));
        wanted.put("sort_order", content.path("sortOrder").asInt(50));
        wanted.put("start_path", startPath(content));
        wanted.put("theme", theme(content));
        List<String> differing = new ArrayList<>();
        wanted.forEach((column, value) -> {
            Object current = here.get(column) instanceof Number n ? (Object) n.intValue() : here.get(column);
            if (!Objects.equals(current, value)) differing.add(column + ": " + current + " -> " + value);
        });
        List<Long> currentApps = jdbc.queryForList(
                "SELECT application_id FROM workspace_applications WHERE workspace_id = ? ORDER BY position", Long.class, id);
        if (!currentApps.equals(applicationIds)) differing.add("applications");
        return differing;
    }

    /** An application belongs to one workspace: a name means this workspace's application or an unplaced one. */
    private List<Long> applicationsNamed(String name, Long workspaceId) {
        String unplaced = "id NOT IN (SELECT application_id FROM workspace_applications)";
        if (workspaceId == null)
            return jdbc.queryForList("SELECT id FROM applications WHERE name = ? AND " + unplaced + " ORDER BY id",
                    Long.class, name);
        return jdbc.queryForList("SELECT id FROM applications WHERE name = ? AND (id IN (SELECT application_id FROM "
                + "workspace_applications WHERE workspace_id = ?) OR " + unplaced + ") ORDER BY id", Long.class, name,
                workspaceId);
    }

    private void writeApplications(long id, List<Long> applicationIds) {
        jdbc.update("DELETE FROM workspace_applications WHERE workspace_id = ?", id);
        // One workspace per application: listing it here takes it out of any other.
        for (Long app : applicationIds) jdbc.update("DELETE FROM workspace_applications WHERE application_id = ?", app);
        for (int i = 0; i < applicationIds.size(); i++) {
            jdbc.update("INSERT INTO workspace_applications (workspace_id, application_id, position) VALUES (?, ?, ?)",
                    id, applicationIds.get(i), i);
        }
    }

    private List<String> applicationNames(long workspaceId) {
        return jdbc.queryForList("SELECT a.name FROM workspace_applications wa JOIN applications a "
                + "ON a.id = wa.application_id WHERE wa.workspace_id = ? ORDER BY wa.position", String.class, workspaceId);
    }

    /**
     * Only an address inside the application is taken over; anything else counts as none. A page route comes by
     * page uuid and is stored with this installation's page id, as menu entries are.
     */
    /** The theme of the file as stored text (cleaned like a theme saved in the settings); null without one. */
    private static String theme(JsonNode content) {
        JsonNode theme = content.path("theme");
        return theme.isObject() ? WorkspaceTheme.write(MAPPER.convertValue(theme, new TypeReference<Map<String, Object>>() { })) : null;
    }

    private String startPath(JsonNode content) {
        String path = AppWorkspaceRules.normalizeStartPath(text(content, "startPath"));
        if (path == null || !path.contains("/appbuilder/")) return path;
        Map<String, Long> idByUuid = new TreeMap<>();
        jdbc.queryForList("SELECT id, uuid FROM appbuilder_page WHERE uuid IS NOT NULL").forEach(row ->
                idByUuid.put(String.valueOf(row.get("uuid")), ((Number) row.get("id")).longValue()));
        return LayoutReferences.appbuilderPathsToIds(path, idByUuid);
    }

    /** A start path that routes to a page by its local id leaves with the page's uuid instead. */
    private String stablePath(String path) {
        if (path == null || !LayoutReferences.hasAppbuilderPageId(path)) return path;
        Map<Long, String> uuidById = new TreeMap<>();
        jdbc.queryForList("SELECT id, uuid FROM appbuilder_page WHERE uuid IS NOT NULL").forEach(row ->
                uuidById.put(((Number) row.get("id")).longValue(), String.valueOf(row.get("uuid"))));
        return LayoutReferences.appbuilderPathsToUuids(path, uuidById);
    }

    private static String text(JsonNode content, String field) {
        JsonNode node = content.get(field);
        return node == null || node.isNull() ? null : node.asText();
    }

    private static String textOr(JsonNode content, String field, String fallback) {
        String value = text(content, field);
        return value == null || value.isBlank() ? fallback : value;
    }
}
