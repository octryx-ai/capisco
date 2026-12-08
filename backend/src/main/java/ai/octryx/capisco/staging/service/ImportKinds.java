package ai.octryx.capisco.staging.service;

import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;

/** What the import knows per kind: order of files, tables, identifiers and references. */
final class ImportKinds {

    private ImportKinds() {
    }

    /**
     * Order when creating: what points at something else comes later. When deleting exactly the other way round -
     * otherwise a reference dangles.
     */
    static final List<String> ORDER = List.of(
            // Definitions first: a tenant's values name their property by key.
            "tenant-properties", "tenants", "roles", "groups",
            // Languages and namespaces before the texts: a text without a registered language could not be selected
            // in the UI.
            "languages", "translation-namespaces", "translations",
            // Workspaces after the applications they list by name and the pages their start path routes to.
            "applications", "pages", StagingWorkspaces.FOLDER, "workflows", "mapping-lists", "themes",
            // Uploaded icons stand on their own: pages and reference lists only name their keys.
            StagingIcons.FOLDER,
            // After the reference lists and after tenants and groups: a list column names the vocabulary it draws
            // from, and a release names a tenant. Both are matched by name, so both have to be here first.
            "list-definitions",
            /*
             * Before the datasets and queries, not after them. A dataset points at a datasource and the column is NOT
             * NULL, so a dataset that arrives first is not merely unlinked - it cannot be written at all.
             */
            "environment", "datasources", "service-connections",
            // Right after the data sources it names, by uuid.
            "module-bindings",
            // The per-field decisions on personal data name their data source too.
            "pii-fields",
            // After the data sources: a model names the one it was adopted from, and matching that by name needs it
            // to be there already.
            "schema-models",
            // With the schema models and for the same reason: a housekeeping rule names the data source it cleans,
            // and that has to exist here first.
            "housekeeping-dataset-rules",
            "calendars", "dialogs", "datasets", "queries",
            // After the datasets and workspaces it names by key.
            StagingOntology.FOLDER,
            // After the calendars, workspaces and workflows they name: policies count in a calendar, triggers start a
            // workflow.
            StagingTeamwork.POLICIES, StagingTeamwork.SNIPPETS, StagingTeamwork.TRIGGERS,
            // After datasets and data sources: a policy names its target.
            "approval-policies", "custom-widgets", "scripts",
            "menu", "pages/layout", "workflows/graph", "action-buttons",
            // Last: a module's configuration may name a tenant, and the tenant has to exist here before it can be
            // resolved.
            "modules");

    /** Columns of generic kinds that route to a page (see StagingExportService.PAGE_ROUTE_FIELDS). */
    static final Map<String, String> PAGE_ROUTE_COLUMNS = Map.of("menu_items", "path", "applications", "start_path");

    static final Reference TENANT_PARENT =
            new Reference("parentName", "parent_id", "SELECT id FROM tenants WHERE name = :w");

    /**
     * A kind that may be cleaned up when mirroring. {@code beforeDelete} clears away what hangs on the object
     * (versions of a page, for instance).
     */
    /** Tables that point at a data source, many without a foreign key that would stop a delete. */
    static final List<String[]> DATA_SOURCE_USERS = List.of(
            new String[]{"datasets", "datasource_id", "dataset"},
            new String[]{"dataset_datasources", "datasource_id", "dataset"},
            new String[]{"schema_model", "datasource_id", "schema model"},
            new String[]{"schema_model_plan", "datasource_id", "schema plan"},
            new String[]{"housekeeping_dataset_rule", "datasource_id", "housekeeping rule"},
            new String[]{"module_datasource_bindings", "datasource_id", "module binding"},
            new String[]{"tenant_table_rules", "datasource_id", "tenant table rule"},
            new String[]{"mcp_chat_clients", "datasource_id", "chat client"},
            new String[]{"data_undo", "datasource_id", "undo record"});

    record Stored(String area, String table, String idField,
                           String nameField, String fileField, List<String> beforeDelete) { }

    static final List<Stored> STORED_VARIANTS = List.of(
            new Stored("tenant-properties", "tenant_properties", "property_key", "name", "propertyKey",
                    List.of("DELETE FROM tenant_property_values WHERE property_id = :id",
                            "DELETE FROM tenant_alias_property_values WHERE property_id = :id")),
            new Stored("action-buttons", "workflow_action_buttons", "uuid", "name", "uuid", List.of()),
            new Stored("menu", "menu_items", "uuid", "title", "uuid",
                    List.of("UPDATE menu_items SET parent_id = null WHERE parent_id = :id",
                            "DELETE FROM menu_item_roles WHERE menu_item_id = :id")),
            new Stored("custom-widgets", "appbuilder_custom_widgets", "uuid", "name", "uuid", List.of()),
            new Stored("queries", "appbuilder_query_definition", "uuid", "name", "uuid", List.of()),
            new Stored("datasets", "datasets", "name", "name", "name",
                    List.of("DELETE FROM dataset_columns WHERE dataset_id = :id",
                            "DELETE FROM dataset_datasources WHERE dataset_id = :id",
                            "DELETE FROM dataset_acl WHERE dataset_id = :id")),
            // After the datasets, before the data sources: a model is one of the things that keep a source in use.
            // Its plans are this installation's history of it and go with it.
            new Stored("schema-models", "schema_model", "uuid", "name", "uuid",
                    List.of("DELETE FROM schema_model_plan WHERE model_uuid = "
                            + "(SELECT uuid FROM schema_model WHERE id = :id)")),
            /*
             * A data source no longer in the repository - typically one marked "local only" at the source. Only its
             * parameters and its query history go with it; whether anything still USES it is checked before
             * (dataSourceInUse) - several of those references have no foreign key that would stop the delete.
             */
            new Stored("datasources", "datasources", "name", "name", "name",
                    List.of("DELETE FROM datasource_parameters WHERE datasource_id = :id",
                            "DELETE FROM query_logs WHERE datasource_id = :id")),
            new Stored("dialogs", "appbuilder_dialog_definition", "uuid", "name", "uuid", List.of()),
            new Stored("calendars", "business_calendar", "uuid", "name", "uuid", List.of()),
            new Stored("mapping-lists", "mapping_lists", "uuid", "name", "uuid",
                    List.of("DELETE FROM mapping_item_source_values WHERE mapping_item_id IN "
                                    + "(SELECT id FROM mapping_items WHERE mapping_list_id = :id)",
                            "DELETE FROM mapping_items WHERE mapping_list_id = :id")),
            new Stored("workflows", "workflows", "uuid", "name", "uuid",
                    List.of("DELETE FROM workflow_versions WHERE workflow_id = :id")),
            new Stored("pages", "appbuilder_page", "uuid", "name", "uuid",
                    List.of("DELETE FROM appbuilder_page_version WHERE page_id = :id",
                            "DELETE FROM user_custom_settings WHERE page_id = :id")),
            new Stored("scripts", "scripts", "name", "name", "name",
                    List.of("DELETE FROM script_versions WHERE script_id = :id")),
            new Stored("applications", "applications", "name", "name", "name",
                    List.of("DELETE FROM application_roles WHERE application_id = :id")),
            // Group: the assignment of users and the record permissions go along. What the tenant holds in
            // operational data does NOT go along - if the foreign key jams, the tenant stays standing and the message
            // says why.
            new Stored("groups", "app_groups", "name", "name", "name",
                    List.of("DELETE FROM user_groups WHERE group_id = :id",
                            "DELETE FROM dataset_acl WHERE group_id = :id")),
            new Stored("roles", "app_roles", "role_name", "role_name", "roleName", List.of()),
            new Stored("tenants", "tenants", "name", "name", "name", List.of())
    );

    /**
     * A reference to another object, carried in the repository as a NAME. {@code key} stands in the file, {@code
     * column} in the table, {@code sql} resolves the name into the local id.
     */
    record Reference(String key, String column, String sql) { }

    record ImportKind(String label, String table, String idField,
                          String nameField, List<String> fields, Map<String, Object> required,
                          List<Reference> references) {
        ImportKind(String label, String table, String idField,
               String nameField, List<String> fields, Map<String, Object> required) {
            this(label, table, idField, nameField, fields, required, List.of());
        }
    }

    static final Map<String, ImportKind> IMPORT_KINDS = Map.ofEntries(
            Map.entry("applications", new ImportKind("Application", "applications", "name", "name",
                    List.of("name", "slug", "description", "icon", "color", "sort_order", "type",
                            "start_path", "external_url", "active", "stages",
                            "module_enabled", "module_roles_applied"),
                    // The default for a file that does not carry the type. It has to be one of the three the platform
                    // knows (see Application) - "INTERNAL" stood here, and no line of code anywhere reacts to that
                    // value: an application imported that way ends up with a type nothing understands, and its kind
                    // can afterwards only be guessed from its pages.
                    Map.of("type", "BUILDER"))),
            Map.entry("pages", new ImportKind("Page", "appbuilder_page", "uuid", "name",
                    List.of("name", "slug", "uuid", "stages"),
                    Map.of("design_id", 1),
                    List.of(new Reference("applicationName", "application_id",
                            "SELECT id FROM applications WHERE name = :w")))),
            Map.entry("workflows", new ImportKind("Flow", "workflows", "uuid", "name",
                    List.of("uuid", "name", "description", "entry_point", "active", "stages"),
                    Map.of("active", true, "entry_point", "manual"))),
            Map.entry("themes", new ImportKind("Shared theme", "appbuilder_themes", "name", "name",
                    List.of("name", "tokens"), Map.of("active", false,
                    "updated_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now())))),
            Map.entry("mapping-lists", new ImportKind("Mapping list", "mapping_lists", "uuid", "name",
                    List.of("uuid", "name", "description", "type", "is_active", "is_system"),
                    Map.of("created_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now()),
                           "updated_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now()),
                           "is_active", true, "is_system", false, "type", "GENERIC"))),
            /*
             * A new rule arrives reporting only. It was written against one installation's data and lands on
             * another's, where the number it would remove is one somebody has to look at before it happens.
             */
            Map.entry("housekeeping-dataset-rules", new ImportKind("Housekeeping rule",
                    "housekeeping_dataset_rule", "uuid", "name",
                    List.of("uuid", "name", "description", "table_name", "time_column",
                            "keep_days", "condition"),
                    Map.of("dry_run", true, "enabled", true),
                    List.of(new Reference("datasourceName", "datasource_id",
                            "SELECT id FROM datasources WHERE name = :w")))),
            Map.entry("calendars", new ImportKind("Calendar", "business_calendar", "uuid", "name",
                    List.of("uuid", "name", "description", "weekend_days", "active", "tenant_id", "holidays", "time_zone",
                            "working_hours"),
                    Map.of("active", true))),
            Map.entry("menu", new ImportKind("Menu", "menu_items", "uuid", "title",
                    List.of("uuid", "title", "path", "type", "position", "icon",
                            "translation_key", "visible", "external", "stages"),
                    Map.of("type", "ITEM", "position", 999),
                    List.of(new Reference("parentUuid", "parent_id",
                            "SELECT id FROM menu_items WHERE uuid = :w"),
                            // Like a page's: the application by name. A menu entry without it is unassigned in the
                            // target.
                            new Reference("applicationName", "application_id",
                                    "SELECT id FROM applications WHERE name = :w")))),
            /*
             * The shape of a list, not its contents. Entries never travel - see the export - so a list arrives here
             * empty and is filled by whoever works in this environment.
             */
            Map.entry("list-definitions", new ImportKind("List definition",
                    "listmanager_list_definitions", "unique_identifier", "name",
                    List.of("unique_identifier", "name", "description", "match_type",
                            "output_tag", "output_description", "status",
                            "duplicate_check_enabled", "tenant_specific",
                            "valid_from_mandatory", "valid_until_mandatory"),
                    Map.of("status", "INACTIVE", "match_type", "ANY",
                           "created_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now()),
                           "updated_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now())),
                    List.of(new Reference("ownerTenantName", "tenant_id",
                            "SELECT id FROM tenants WHERE name = :w")))),
            Map.entry("dialogs", new ImportKind("Dialog", "appbuilder_dialog_definition", "uuid", "name",
                    List.of("uuid", "name", "title", "description", "purpose", "fields_json"),
                    Map.of())),
            Map.entry("datasets", new ImportKind("Dataset", "datasets", "name", "name",
                    List.of("uuid", "name", "description", "type", "table_name", "query", "telemetry"),
                    Map.of("created_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now())),
                    List.of(new Reference("datasourceName", "datasource_id",
                            "SELECT id FROM datasources WHERE name = :w")))),
            Map.entry("queries", new ImportKind("Query", "appbuilder_query_definition", "uuid", "name",
                    List.of("uuid", "name", "description", "sql_text"), Map.of(),
                    List.of(new Reference("datasetName", "dataset_id",
                            "SELECT id FROM datasets WHERE name = :w")))),
            Map.entry("custom-widgets", new ImportKind("Custom widget", "appbuilder_custom_widgets", "uuid", "name",
                    List.of("uuid", "name", "label", "description", "category", "icon",
                            "code", "properties_schema", "enabled"),
                    Map.of("enabled", true,
                           "created_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now())))),
            Map.entry("action-buttons", new ImportKind("Action button", "workflow_action_buttons", "uuid", "name",
                    List.of("uuid", "name", "label", "description", "icon", "color",
                            "allowed_roles", "enabled", "execute_draft", "input_template",
                            "requires_confirmation"),
                    Map.of("enabled", true,
                           "created_at", java.sql.Timestamp.valueOf(java.time.LocalDateTime.now())),
                    List.of(new Reference("workflowUuid", "workflow_id",
                            "SELECT id FROM workflows WHERE uuid = :w"))))
    );

    static List<Map.Entry<String, String>> sortedFiles(Map<String, String> files) {
        List<Map.Entry<String, String>> allEntries = new ArrayList<>(files.entrySet());
        allEntries.sort(Comparator.comparingInt(e -> rank(e.getKey())));
        return allEntries;
    }

    /**
     * The position of a file in {@link #ORDER} - by the most specific entry. The first match is not enough:
     * "pages/layout/x.json" starts with "pages/" too, and was ranked with the page records - before the datasets.
     */
    static int rank(String path) {
        int best = ORDER.size();
        int bestLength = -1;
        for (int i = 0; i < ORDER.size(); i++) {
            String prefix = ORDER.get(i) + "/";
            if (path.startsWith(prefix) && prefix.length() > bestLength) {
                best = i;
                bestLength = prefix.length();
            }
        }
        return best;
    }

    /** A reference written before its target existed, resolved after the run. */
    record Pending(String table, Long id, Reference reference, String value) { }

    /**
     * A page route ({@code /appbuilder/<uuid>/view}) whose page was not here when the row was written - an
     * application comes before the pages, so on an empty target its start page is always "not yet". Resolved after
     * the run; a page still missing then is a note, and the route stays as it came.
     */
    record PendingRoute(String table, Long id, String column, String value) { }
}
