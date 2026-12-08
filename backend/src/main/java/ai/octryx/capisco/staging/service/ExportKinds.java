package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import java.util.*;


/** What the export carries per generic kind, and the static helpers shared by its collectors. */
final class ExportKinds {

    private ExportKinds() {
    }

    static final ObjectMapper MAPPER = new ObjectMapper()
            .registerModule(new JavaTimeModule())
            .configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false)
            // Keys sorted: otherwise the order changes with every export and the diff reports changes that are none.
            .configure(SerializationFeature.ORDER_MAP_ENTRIES_BY_KEYS, true)
            .enable(SerializationFeature.INDENT_OUTPUT);

    /** A reference to another object, exported as a name, never as a number: ids differ between environments. */
    public record Reference(String key, String expression) { }

    public record ExportKind(String folder, String table, List<String> fields, String idField,
                      String join, List<Reference> references) {
        public ExportKind(String folder, String table, List<String> fields, String idField) {
            this(folder, table, fields, idField, "", List.of());
        }
    }

    static final String OWNER_JOIN = "LEFT JOIN workspaces ow ON ow.id = t.workspace_id";
    static final Reference OWNER = new Reference(WorkspaceImportPlanner.OWNER_FIELD, "ow.workspace_key");

    /**
     * Deliberately over tables and not over the entities: the export should take along exactly what is needed in the
     * target environment, and nothing that arises there anew (timestamps, counters, running numbers).
     */
    static final List<ExportKind> KINDS = List.of(
            // module_enabled is the module's switch (a module switched off at the source must be off everywhere);

            // module_roles_applied says the module's role default was taken over once, so the registry does not lay
            // it over the roles that travel (collectApplicationRoles). module_id does not travel: each installation
            // registers its modules.
            new ExportKind("applications", "applications",
                    List.of("name", "slug", "description", "icon", "color", "sort_order", "type",
                            "start_path", "external_url", "active", "stages",
                            "module_enabled", "module_roles_applied"), "name"),
            new ExportKind("pages", "appbuilder_page",
                    List.of("name", "slug", "uuid", "stages"), "uuid",
                    "LEFT JOIN applications a ON a.id = t.application_id",
                    List.of(new Reference("applicationName", "a.name"))),
            new ExportKind("menu", "menu_items",
                    List.of("uuid", "title", "path", "type", "position", "icon",
                            "translation_key", "visible", "external", "stages"), "uuid",
                    // The application a menu entry belongs to travels by name, like a page's. Without it entries
                    // would arrive without their application.
                    "LEFT JOIN menu_items p ON p.id = t.parent_id "
                            + "LEFT JOIN applications ma ON ma.id = t.application_id",
                    List.of(new Reference("parentUuid", "p.uuid"),
                            new Reference("applicationName", "ma.name"))),
            // The owning workspace travels by key (null = Global), so an import knows what is shared.
            new ExportKind("workflows", "workflows",
                    List.of("uuid", "name", "description", "entry_point", "active", "current_version", "stages"), "uuid",
                    OWNER_JOIN, List.of(OWNER)),
            new ExportKind("mapping-lists", "mapping_lists",
                    List.of("uuid", "name", "description", "type", "is_active", "is_system"), "uuid",
                    OWNER_JOIN, List.of(OWNER)),
            // Shared presentation definitions travel; global activation belongs to the target.
            new ExportKind("themes", "appbuilder_themes", List.of("name", "tokens"), "name"),
            // A dialog without its fields would only be a name. What makes it up stands in fields_json - that has to
            // come along, otherwise nothing usable travels.
            /*
             * The list definitions - the shape of a list, never its contents. A list's entries are the tenants' own
             * data, maintained by the people who use the list.
             */
            new ExportKind("list-definitions", "listmanager_list_definitions",
                    List.of("unique_identifier", "name", "description", "match_type",
                            "output_tag", "output_description", "status",
                            "duplicate_check_enabled", "tenant_specific",
                            "valid_from_mandatory", "valid_until_mandatory"),
                    "unique_identifier",
                    "LEFT JOIN tenants o ON o.id = t.tenant_id",
                    List.of(new Reference("ownerTenantName", "o.name"))),
            new ExportKind("dialogs", "appbuilder_dialog_definition",
                    List.of("uuid", "name", "title", "description", "purpose", "fields_json"), "uuid"),
            new ExportKind("queries", "appbuilder_query_definition",
                    List.of("uuid", "name", "description", "sql_text"), "uuid",
                    "LEFT JOIN datasets d ON d.id = t.dataset_id "
                            + "LEFT JOIN datasources dq ON dq.id = d.datasource_id "
                            + "WHERE NOT coalesce(dq.local_only, false)",
                    List.of(new Reference("datasetName", "d.name"))),
            // Not the datasets of a source marked "local only": that source does not travel, so neither does what
            // stands on it.
            new ExportKind("datasets", "datasets",
                    List.of("uuid", "name", "description", "type", "table_name", "query", "telemetry"), "name",
                    "LEFT JOIN datasources q ON q.id = t.datasource_id " + OWNER_JOIN
                            + " WHERE NOT coalesce(q.local_only, false) ORDER BY ow.workspace_key NULLS FIRST, t.id",
                    List.of(new Reference("datasourceName", "q.name"), OWNER)),
            /*
             * Only the rules somebody wrote. The built-in system rules are part of the platform and their settings
             * are an operational decision for each installation: a development machine keeping five page versions
             * must never impose that on another environment's audit trail.
             */
            new ExportKind("housekeeping-dataset-rules", "housekeeping_dataset_rule",
                    List.of("uuid", "name", "description", "table_name", "time_column",
                            "keep_days", "condition"), "uuid",
                    "LEFT JOIN datasources hkq ON hkq.id = t.datasource_id WHERE NOT coalesce(hkq.local_only, false)",
                    List.of(new Reference("datasourceName", "hkq.name"))),
            // tenant_id is a free text here (no reference to tenants.id) and travels as it is.
            new ExportKind("calendars", "business_calendar",
                    List.of("uuid", "name", "description", "weekend_days", "active", "tenant_id", "holidays", "time_zone",
                            "working_hours"), "uuid"),
            new ExportKind("custom-widgets", "appbuilder_custom_widgets",
                    List.of("uuid", "name", "label", "description", "category", "icon",
                            "code", "properties_schema", "enabled"), "uuid"),
            new ExportKind("action-buttons", "workflow_action_buttons",
                    List.of("uuid", "name", "label", "description", "icon", "color",
                            "allowed_roles", "enabled", "execute_draft", "input_template",
                            "requires_confirmation"), "uuid",
                    "LEFT JOIN workflows w ON w.id = t.workflow_id",
                    List.of(new Reference("workflowUuid", "w.uuid")))
    );

    /** jsonb columns among the exported fields (see the import's JSON_COLUMNS). */
    static final Set<String> JSON_COLUMNS = Set.of("business_calendar.holidays", "business_calendar.working_hours");

    /** The kinds that stand in the manifest - outside {@link #KINDS}. */
    static final List<String> FURTHER_KINDS = List.of(
            "schema-models",
            "tenant-properties", "tenants", "roles", "groups", "scripts", "languages",
            "translation-namespaces", "translations",
            "datasources", "service-connections", "environment", "module-bindings", "pii-fields",
            "approval-policies", StagingWorkspaces.FOLDER, StagingOntology.FOLDER, StagingIcons.FOLDER,
            StagingTeamwork.POLICIES, StagingTeamwork.SNIPPETS, StagingTeamwork.TRIGGERS);

    /**
     * A page layout with every local id replaced by its stable reference: datasets by name; reference lists, pages,
     * dialogs and workflows by uuid; page routes ({@code /appbuilder/<id>/view}) by the page's uuid.
     */
    static String stableLayout(String layout, Map<Long, String> datasetNames, Map<Long, String> listUuids,
                               Map<Long, String> pageUuids, Map<Long, String> dialogUuids,
                               Map<Long, String> workflowUuids) {
        String out = LayoutReferences.mappingToUuids(LayoutReferences.toNames(layout, datasetNames), listUuids);
        out = LayoutReferences.idsToStable(out, "datasetId", datasetNames);
        out = LayoutReferences.idsToStable(out, "pageId", pageUuids);
        out = LayoutReferences.idsToStable(out, LayoutReferences.PAGE_KEYS, pageUuids);
        out = LayoutReferences.idsToStable(out, "requestDialogId", dialogUuids);
        out = LayoutReferences.idsToStable(out, "responseDialogId", dialogUuids);
        out = LayoutReferences.idsToStable(out, LayoutReferences.WORKFLOW_KEYS, workflowUuids);
        out = LayoutReferences.appbuilderPathsToUuids(out, pageUuids);
        return out;
    }

    /** A workflow graph's nodes with data sources and sub-workflows by uuid. */
    static String stableNodes(String nodes, Map<Long, String> sourceUuids, Map<Long, String> workflowUuids) {
        String out = LayoutReferences.idsToStable(nodes, "dataSourceId", sourceUuids);
        return LayoutReferences.idsToStable(out, LayoutReferences.WORKFLOW_KEYS, workflowUuids);
    }

    /**
     * Fields of a generic kind that route to a page: a menu entry's path and an application's start path. {@code
     * /appbuilder/42/view} leaves as {@code /appbuilder/<page uuid>/view} (see LayoutReferences).
     */
    static final Map<String, String> PAGE_ROUTE_FIELDS = Map.of("menu", "path", "applications", "start_path");

    /** One block of texts: one namespace in one language - the unit of a file. */
    record Block(String area, String language) { }

    /** Turn an identifier into a file name that survives on any file system. */
    static String fileName(Object idField) {
        return String.valueOf(idField).replaceAll("[^A-Za-z0-9._-]", "_");
    }
}
