package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.staging.service.StagingImportService.Difference;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Compares one repository file with this environment and says what an import would do. */
final class ImportComparison {

    private final ImportBindings bindings;
    private final ImportDb db;
    private final ImportFieldComparison fields;
    private final ImportLayouts layouts;
    private final ImportModules modules;
    private final ImportSurplus surplus;
    private final ImportTenants tenants;

    ImportComparison(ImportBindings bindings, ImportDb db, ImportFieldComparison fields, ImportLayouts layouts,
                     ImportModules modules, ImportSurplus surplus, ImportTenants tenants) {
        this.bindings = bindings;
        this.db = db;
        this.fields = fields;
        this.layouts = layouts;
        this.modules = modules;
        this.surplus = surplus;
        this.tenants = tenants;
    }

    List<Difference> compareAll(Map<String, String> files, boolean mirror) {
        List<Difference> allEntries = new ArrayList<>();
        for (var e : sortedFiles(files)) {
            String path = e.getKey();
            if (!path.endsWith(".json") || path.equals("manifest.json")) continue;
            try {
                JsonNode content = MAPPER.readTree(e.getValue());
                Difference u = compareOne(path, content, mirror);
                if (u != null) allEntries.add(u);
            } catch (Exception ex) {
                allEntries.add(new Difference(area(path), path, path, "unreadable", List.of(),
                        "unreadable", ex.getMessage()));
            }
        }
        if (mirror) allEntries.addAll(surplus.surplus(files));
        return allEntries;
    }

    Difference compareOne(String path, JsonNode content, boolean mirror) {
        if (path.startsWith("pages/layout/")) {
            String uuid = text(content, "pageUuid");
            Long id = db.idToIdentifier("appbuilder_page", uuid);
            String version = versionLabel(content);
            if (id == null) {
                return new Difference("pages/layout", uuid, (uuid + " " + version).trim(), "new", List.of(), "draftWithPage");
            }
            boolean same = layouts.sameLayout(id, layouts.layoutForHere(text(content, "layout")));
            return new Difference("pages/layout", uuid, (db.pageName(id) + " " + version).trim(),
                    same ? "unchanged" : "changed", List.of(),
                    same ? "" : (mirror ? "willPublish" : "draft"));
        }
        if (path.startsWith("workflows/graph/")) {
            String uuid = text(content, "workflowUuid");
            Long id = db.idToIdentifier("workflows", uuid);
            String version = versionLabel(content);
            if (id == null) {
                return new Difference("workflows/graph", uuid, (uuid + " " + version).trim(), "new", List.of(), "draftWithWorkflow");
            }
            // Compare here as well: otherwise every synchronisation reported seven changes and every import created
            // seven drafts.
            boolean same = layouts.sameGraph(id, layouts.nodesForHere(text(content, "nodes")), text(content, "edges"));
            return new Difference("workflows/graph", uuid, (db.flowName(id) + " " + version).trim(),
                    same ? "unchanged" : "changed", List.of(),
                    same ? "" : (mirror ? "willPublish" : "draft"));
        }
        if (path.startsWith("approval-policies/")) {
            String label = text(content, "targetType") + " " + Objects.toString(text(content, "targetName"), "(all)");
            if (!"ALL".equals(policyTargetRef(content)) && bindings.policyTarget(content) == null) {
                return new Difference("approval-policies", label, label, "unreadable", List.of(),
                        "target not found: " + text(content, "targetName"));
            }
            Object[] here = bindings.policyHere(content);
            if (here == null) return new Difference("approval-policies", label, label, "new", List.of(), "");
            List<String> differing = new ArrayList<>();
            if (!Objects.equals(String.valueOf(here[1]), String.valueOf(flag(content, "enabled", true)))) {
                differing.add("enabled: " + here[1] + " -> " + flag(content, "enabled", true));
            }
            if (!Objects.equals(here[2], text(content, "note"))) differing.add("note");
            return new Difference("approval-policies", label, label,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("pii-fields/")) {
            String label = text(content, "dataSourceName") + ": " + text(content, "table") + "." + text(content, "column");
            Long source = bindings.bindingSource(content);
            if (source == null) {
                return new Difference("pii-fields", label, label, "unreadable", List.of(),
                        "data source not found: " + text(content, "dataSourceName"));
            }
            Object[] here = bindings.piiFieldHere(source, content);
            if (here == null) return new Difference("pii-fields", label, label, "new", List.of(), "");
            List<String> differing = new ArrayList<>();
            if (!Objects.equals(String.valueOf(here[1]), String.valueOf(flag(content, "masked", false)))) {
                differing.add("masked: " + here[1] + " -> " + flag(content, "masked", false));
            }
            if (!Objects.equals(here[2], text(content, "maskType"))) {
                differing.add("maskType: " + here[2] + " -> " + text(content, "maskType"));
            }
            if (!Objects.equals(here[3], text(content, "note"))) differing.add("note");
            return new Difference("pii-fields", label, label, differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("module-bindings/")) {
            String need = text(content, "needKey");
            Long source = bindings.bindingSource(content);
            Number here = (Number) db.firstValue("SELECT datasource_id FROM module_datasource_bindings WHERE need_key = :w", need);
            if (source == null) {
                return new Difference("module-bindings", need, need, "unreadable", List.of(),
                        "data source not found: " + text(content, "dataSourceName"));
            }
            if (here == null) return new Difference("module-bindings", need, need, "new", List.of(), "");
            boolean same = here.longValue() == source;
            return new Difference("module-bindings", need, need, same ? "unchanged" : "changed",
                    same ? List.of() : List.of("dataSource: -> " + text(content, "dataSourceName")), "");
        }
        if (path.startsWith("tenant-properties/")) {
            String key = text(content, "propertyKey");
            Long id = db.firstId("SELECT id FROM tenant_properties WHERE property_key = :w", key);
            if (id == null) {
                return new Difference("tenant-properties", key, key, "new", List.of(), "willCreate");
            }
            List<String> differing = fields.compareColumns("tenant_properties", id, content, COLUMNS_TENANT_PROPERTY);
            return new Difference("tenant-properties", key, key,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("tenants/")) {
            String name = text(content, "name");
            Long id = db.idToName("tenants", name);
            if (id == null) {
                return new Difference("tenants", name, name, "new", List.of(), "willCreate");
            }
            // Earlier only "present" stood here - and the import did not touch an existing tenant either. That way
            // the two keys never reached a tenant that already existed in the target environment, so practically
            // never.
            List<String> differing = tenants.compareTenantFields(id, content);
            return new Difference("tenants", name, name,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("languages/")) {
            String code = text(content, "languageCode");
            Long id = db.firstId("SELECT id FROM languages WHERE language_code = :w", code);
            if (id == null) return new Difference("languages", code, code, "new", List.of(), "willCreate");
            List<String> differing = fields.compareColumns("languages", id, content, COLUMNS_LANGUAGE);
            return new Difference("languages", code, code,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("translation-namespaces/")) {
            String key = text(content, "namespaceKey");
            Long id = db.firstId("SELECT id FROM translation_namespaces WHERE namespace_key = :w", key);
            if (id == null) {
                return new Difference("translation-namespaces", key, key,
                        "new", List.of(), "willCreate");
            }
            List<String> differing = fields.compareColumns("translation_namespaces", id, content,
                    COLUMNS_AREA);
            return new Difference("translation-namespaces", key, key,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("translations/")) {
            String label = text(content, "namespace") + " / " + text(content, "languageCode");
            List<String> differing = fields.compareTranslations(content, mirror);
            return new Difference("translations", label, label,
                    differing.isEmpty() ? "unchanged" : "changed", differing, "");
        }
        if (path.startsWith("roles/")) {
            String name = text(content, "roleName");
            return new Difference("roles", name, name,
                    db.count("app_roles", "role_name", name) == 0 ? "new" : "present", List.of(), "");
        }
        if (path.startsWith("groups/")) {
            String name = text(content, "name");
            return new Difference("groups", name, name,
                    db.count("app_groups", "name", name) == 0 ? "new" : "present", List.of(),
                    text(content, "tenantName") != null ? "tenant" : "", text(content, "tenantName"));
        }
        if (path.startsWith("scripts/")) {
            String name = text(content, "name");
            Long id = db.idToName("scripts", name);
            if (id == null) return new Difference("scripts", name, name, "new", List.of(), "willCreate");
            boolean same = Objects.equals(normal(db.scriptContent(id)), normal(text(content, "content")));
            return new Difference("scripts", name, name,
                    same ? "unchanged" : "changed", List.of(), same ? "" : "willPublish");
        }
        if (path.startsWith("environment/")) {
            String name = text(content, "name");
            Long id = db.idToName("environment_variable", name);
            if (id == null) {
                return new Difference("environment", name, name, "new", List.of(), "needsValue");
            }
            boolean set = db.assignedVariable(name);
            return new Difference("environment", name, name,
                    set ? "present" : "changed",
                    set ? List.of() : List.of("value: (empty) -> needed"),
                    set ? "" : "needsValue");
        }
        if (path.startsWith("datasources/") || path.startsWith("service-connections/")) {
            boolean source = path.startsWith("datasources/");
            String area = source ? "datasources" : "service-connections";
            String table = source ? "datasources" : "service_connection";
            String name = text(content, "name");
            Long id = db.connectionId(table, content);
            // If it is missing, it is CREATED - with everything that is a setting. What needs a value of its own here
            // stands in the hint and afterwards in the form.
            if (id == null) {
                return new Difference(area, name, name, "new",
                        fields.openFields(content), "willCreateNeedsValues");
            }
            // Present: settings are compared as everywhere else - and a renamed source (found by its stable id) shows
            // its new name.
            List<String> differing = fields.compareConnectionFields(table, id, content);
            String hereName = db.nameOf(table, id);
            if (name != null && !name.equals(hereName)) {
                differing.add(0, "name: " + shorten(hereName) + " -> " + shorten(name));
            }
            List<String> missingValues = fields.missingVariables(content);
            if (!missingValues.isEmpty()) differing.add("variables: " + String.join(", ", missingValues));
            return new Difference(area, name, name,
                    differing.isEmpty() ? "present" : "changed", differing,
                    differing.isEmpty() ? "keepConnection"
                            : (missingValues.isEmpty() ? "settingsChanged" : "needsValue"));
        }

        if (path.startsWith("modules/")) {
            return modules.moduleDifference(path, content);
        }

        if (path.startsWith("schema-models/")) {
            String uuid = text(content, "uuid");
            String name = text(content, "name");
            if (uuid == null) return null;
            Long id = db.idToIdentifier("schema_model", uuid);
            if (id == null) {
                return new Difference("schema-models", uuid, name, "new", List.of(),
                        "willCreate");
            }
            String here = String.valueOf(db.em().createNativeQuery(
                    "SELECT content_hash FROM schema_model WHERE id = :id")
                    .setParameter("id", id).getSingleResult());
            boolean same = here.equals(text(content, "contentHash"));
            return new Difference("schema-models", uuid, name,
                    same ? "unchanged" : "changed",
                    same ? List.of() : List.of("the described schema differs"),
                    // Worth saying every time: an arriving model changes no database. What it changes is what this
                    // environment will be measured against from now on.
                    same ? "" : "describesOnly");
        }

        String area = area(path);
        ImportKind importKind = IMPORT_KINDS.get(area);
        if (importKind == null) return null;

        String identifier = text(content, importKind.idField());
        if (identifier == null) return null;
        Long id = db.kindId(importKind, content, identifier);
        String name = text(content, importKind.nameField());

        if (id == null) {
            return new Difference(area, identifier, name, "new", List.of(), "willCreate");
        }
        List<String> differing = fields.compareFields(importKind, id, content);
        differing.addAll(fields.compareReferences(importKind, id, content));
        differing.addAll(fields.compareAttachments(area, id, content));
        return new Difference(area, identifier, name,
                differing.isEmpty() ? "unchanged" : "changed", differing, "");
    }
}
