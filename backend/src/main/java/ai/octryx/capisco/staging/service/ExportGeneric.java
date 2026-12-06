package ai.octryx.capisco.staging.service;

import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Exports the generic kinds, list entries and shapes, menu and application roles, and scripts. */
final class ExportGeneric {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    private final ExportDb db;

    ExportGeneric(ExportDb db) {
        this.db = db;
    }

    /**
     * The ENTRIES of a mapping list. Without them a list would only be a name, and none of its entries would travel.
     */
    @SuppressWarnings("unchecked")
    void collectListEntries(Map<String, String> files, Set<String> failed) {
        try {
            Map<String, List<Map<String, Object>>> perList = new HashMap<>();
            // The other spellings (250, FR, FRA for one country) travel with the entry, or the target's list stops
            // matching. string_agg uses a newline as separator: the values are ISO codes and names, never a newline.
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT l.uuid, i.source_value, i.display_value, i.text_value, i.sort_order, "
                            + "i.is_active, i.background_color, i.text_color, i.icon_name, "
                            + "i.icon_color, i.icon_display_mode, i.custom_renderer, i.custom_style, "
                            + "(SELECT string_agg(v.source_value, chr(10) ORDER BY v.source_value) "
                            + "   FROM mapping_item_source_values v WHERE v.mapping_item_id = i.id) "
                            + "FROM mapping_items i JOIN mapping_lists l ON l.id = i.mapping_list_id "
                            + "WHERE l.uuid IS NOT NULL ORDER BY l.uuid, i.sort_order, i.source_value")
                    .getResultList();
            String[] fields = {"sourceValue", "displayValue", "textValue", "sortOrder", "isActive",
                    "backgroundColor", "textColor", "iconName", "iconColor", "iconDisplayMode",
                    "customRenderer", "customStyle", "sourceValues"};
            for (Object[] z : rows) {
                Map<String, Object> entry = new TreeMap<>();
                for (int i = 0; i < fields.length; i++) entry.put(fields[i], z[i + 1]);
                // A list, not one glued string: the file has to stay readable and a diff has to show one added
                // spelling as one line.
                Object spellings = entry.get("sourceValues");
                entry.put("sourceValues", spellings == null || String.valueOf(spellings).isEmpty()
                        ? List.of() : List.of(String.valueOf(spellings).split("\n")));
                perList.computeIfAbsent(String.valueOf(z[0]), k -> new ArrayList<>()).add(entry);
            }
            for (var e : perList.entrySet()) {
                String path = "mapping-lists/" + fileName(e.getKey()) + ".json";
                String present = files.get(path);
                if (present == null) continue;
                Map<String, Object> object = MAPPER.readValue(present, TreeMap.class);
                object.put("items", e.getValue());
                files.put(path, MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            // Without its entries the file of a list is incomplete - so the whole ExportKind counts as not exported.
            failed.add("mapping-lists");
            logger.warn("List entries not exported: {}", e.getMessage());
        }
    }

    /**
     * Who may see a menu item. If the item travels without its roles, it is visible in the target environment either
     * to everybody or to nobody - both wrong, and one of them is a permissions problem.
     */
    @SuppressWarnings("unchecked")
    void collectMenuPermissions(Map<String, String> files, Set<String> failed) {
        try {
            Map<String, List<String>> perPoint = new HashMap<>();
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT m.uuid, r.role FROM menu_item_roles r "
                            + "JOIN menu_items m ON m.id = r.menu_item_id WHERE m.uuid IS NOT NULL "
                            + "ORDER BY m.uuid, r.role").getResultList()) {
                perPoint.computeIfAbsent(String.valueOf(z[0]), k -> new ArrayList<>())
                        .add(String.valueOf(z[1]));
            }
            Map<String, List<String>> perFile = new HashMap<>();
            perPoint.forEach((uuid, roles) -> perFile.put("menu/" + fileName(uuid) + ".json", roles));
            // Every entry states its roles, an entry without any as "roles": []. The import keeps this environment's
            // roles when the key is missing (an older export, or a module's own section) - so "none" has to be said
            // out loud, or it could never travel.
            for (String path : new ArrayList<>(files.keySet())) {
                if (!path.startsWith("menu/") || !path.endsWith(".json")) continue;
                Map<String, Object> object = MAPPER.readValue(files.get(path), TreeMap.class);
                object.put("roles", perFile.getOrDefault(path, List.of()));
                files.put(path, MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add("menu");
            logger.warn("Menu permissions not exported: {}", e.getMessage());
        }
    }

    /**
     * Who may see an application - the roles in application_roles. Always written, an empty list included: empty
     * means "everyone", and that has to travel as much as a restriction does.
     */
    @SuppressWarnings("unchecked")
    void collectApplicationRoles(Map<String, String> files, Set<String> failed) {
        try {
            Map<String, List<String>> perApp = new HashMap<>();
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT a.name, r.role FROM application_roles r "
                            + "JOIN applications a ON a.id = r.application_id ORDER BY a.name, r.role")
                    .getResultList()) {
                perApp.computeIfAbsent(String.valueOf(z[0]), k -> new ArrayList<>()).add(String.valueOf(z[1]));
            }
            for (String path : new ArrayList<>(files.keySet())) {
                if (!path.startsWith("applications/")) continue;
                Map<String, Object> object = MAPPER.readValue(files.get(path), TreeMap.class);
                object.put("roles", perApp.getOrDefault(String.valueOf(object.get("name")), List.of()));
                files.put(path, MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add("applications");
            logger.warn("Application roles not exported: {}", e.getMessage());
        }
    }

    /** Scripts including their released version - like pages and flows. */
    @SuppressWarnings("unchecked")
    void collectScripts(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT s.name, s.description, s.category, s.language, f.name, v.content "
                            + "FROM scripts s LEFT JOIN script_folders f ON f.id = s.folder_id "
                            + "LEFT JOIN script_versions v ON v.script_id = s.id "
                            // Released version, otherwise the current one: a script without active_version would
                            // otherwise have empty content.
                            + "AND v.version_number = coalesce(s.active_version, s.current_version)")
                    .getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("name", z[0]);
                o.put("description", z[1]);
                o.put("category", z[2]);
                o.put("language", z[3]);
                o.put("folderName", z[4]);
                o.put("content", z[5]);
                files.put("scripts/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("scripts");
            logger.warn("Scripts not exported: {}", e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    void collectKind(ExportKind kind, Map<String, String> files) throws Exception {
        StringBuilder columns = new StringBuilder();
        for (String f : kind.fields()) {
            columns.append(columns.isEmpty() ? "" : ", ").append("t.").append(f);
            // jsonb as its text: the same text the import writes back with a cast
            if (JSON_COLUMNS.contains(kind.table() + "." + f)) columns.append("::text");
        }
        for (Reference v : kind.references()) columns.append(", ").append(v.expression());
        List<Object[]> rows = db.em()
                .createNativeQuery("SELECT " + columns + " FROM " + kind.table() + " t "
                        + kind.join())
                .getResultList();
        Map<Long, String> themeListUuids = "themes".equals(kind.folder())
                ? db.idMap("SELECT id, uuid FROM mapping_lists WHERE uuid IS NOT NULL") : Map.of();
        String routeField = PAGE_ROUTE_FIELDS.get(kind.folder());
        Map<Long, String> routePageUuids = routeField != null
                ? db.idMap("SELECT id, uuid FROM appbuilder_page WHERE uuid IS NOT NULL") : Map.of();
        for (Object[] z : rows) {
            Map<String, Object> object = new TreeMap<>();
            for (int i = 0; i < kind.fields().size(); i++) {
                object.put(kind.fields().get(i), z[i]);
            }
            for (int i = 0; i < kind.references().size(); i++) {
                object.put(kind.references().get(i).key(), z[kind.fields().size() + i]);
            }
            if ("themes".equals(kind.folder()) && object.get("tokens") != null) {
                object.put("tokens", LayoutReferences.mappingToUuids(String.valueOf(object.get("tokens")),
                        themeListUuids));
            }
            if (routeField != null && object.get(routeField) != null) {
                object.put(routeField, LayoutReferences.appbuilderPathsToUuids(
                        String.valueOf(object.get(routeField)), routePageUuids));
            }
            Object idField = object.get(kind.idField());
            if (idField == null || String.valueOf(idField).isBlank()) {
                continue;
            }
            // Names are unique per owner: a second dataset of the same name keeps its workspace in the file name.
            String path = kind.folder() + "/" + fileName(idField) + ".json";
            if (files.containsKey(path)) path = kind.folder() + "/" + fileName(idField + "~"
                    + object.getOrDefault(WorkspaceImportPlanner.OWNER_FIELD, "global")) + ".json";
            files.put(path, MAPPER.writeValueAsString(object));
        }
    }

    /** What makes a list definition a list: its columns and who holds it. Both travel by name, never by id. */
    @SuppressWarnings("unchecked")
    void collectListShape(Map<String, String> files, Set<String> failed) {
        try {
            Map<String, List<Map<String, Object>>> columns = new HashMap<>();
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT d.unique_identifier, c.column_name, c.column_type, c.column_size, "
                            + "c.is_required, c.default_value, c.display_order, c.is_searchable, "
                            + "c.validation_regex, c.validation_message, c.mapping_field, "
                            + "c.mapping_description, c.io_type, c.reference_mapping, m.name "
                            + "FROM listmanager_column_definitions c "
                            + "JOIN listmanager_list_definitions d ON d.id = c.list_definition_id "
                            + "LEFT JOIN mapping_lists m ON m.id = c.mapping_list_id "
                            + "WHERE d.unique_identifier IS NOT NULL "
                            + "ORDER BY d.unique_identifier, c.display_order, c.column_name")
                    .getResultList()) {
                String[] fields = {"columnName", "columnType", "columnSize", "isRequired",
                        "defaultValue", "displayOrder", "isSearchable", "validationRegex",
                        "validationMessage", "mappingField", "mappingDescription", "ioType",
                        "referenceMapping", "vocabularyName"};
                Map<String, Object> column = new TreeMap<>();
                for (int i = 0; i < fields.length; i++) {
                    column.put(fields[i], z[i + 1]);
                }
                columns.computeIfAbsent(String.valueOf(z[0]), k -> new ArrayList<>()).add(column);
            }

            Map<String, List<Map<String, Object>>> releases = new HashMap<>();
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT d.unique_identifier, e.name, g.name "
                            + "FROM listmanager_list_availability a "
                            + "JOIN listmanager_list_definitions d ON d.id = a.list_definition_id "
                            + "JOIN tenants e ON e.id = a.tenant_id "
                            + "LEFT JOIN app_groups g ON g.id = a.group_id "
                            + "WHERE d.unique_identifier IS NOT NULL "
                            + "ORDER BY d.unique_identifier, e.name, g.name")
                    .getResultList()) {
                Map<String, Object> release = new TreeMap<>();
                release.put("tenantName", z[1]);
                release.put("groupName", z[2]);
                releases.computeIfAbsent(String.valueOf(z[0]), k -> new ArrayList<>()).add(release);
            }

            for (String path : new ArrayList<>(files.keySet())) {
                if (!path.startsWith("list-definitions/")) {
                    continue;
                }
                Map<String, Object> object = MAPPER.readValue(files.get(path), TreeMap.class);
                String id = String.valueOf(object.get("unique_identifier"));
                object.put("columns", columns.getOrDefault(id, List.of()));
                object.put("releases", releases.getOrDefault(id, List.of()));
                files.put(path, MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            /*
             * A definition without its columns is a name with nothing under it, and without its releases it would
             * arrive visible to nobody. Either way the kind counts as not exported rather than as gone.
             */
            failed.add("list-definitions");
            logger.warn("List columns and releases not exported: {}", e.getMessage());
        }
    }
}
