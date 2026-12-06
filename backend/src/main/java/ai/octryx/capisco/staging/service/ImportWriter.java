package ai.octryx.capisco.staging.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Creates and updates rows of the generic kinds, including list shapes, attachments and scripts. */
final class ImportWriter {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    private final ImportDb db;
    private final ImportRun run;

    ImportWriter(ImportDb db, ImportRun run) {
        this.db = db;
        this.run = run;
    }

    /** Remembers a written route that still names a page by uuid, for the pass after the run. */
    void rememberOpenRoute(ImportKind importKind, Long id, Map<String, Object> written, JsonNode content) {
        String column = PAGE_ROUTE_COLUMNS.get(importKind.table());
        if (column == null || id == null || !written.containsKey(column) || written.get(column) == null) return;
        if (!LayoutReferences.unknownAppbuilderPages(String.valueOf(written.get(column)), Map.of()).isEmpty()) {
            run.openRoutes.add(new PendingRoute(importKind.table(), id, column, text(content, column)));
        }
    }

    boolean create(ImportKind importKind, JsonNode content) {
        List<String> columns = new ArrayList<>();
        List<String> placeholder = new ArrayList<>();
        Map<String, Object> values = new LinkedHashMap<>();
        for (String field : importKind.fields()) {
            if (!content.has(field)) continue;
            columns.add(field);
            placeholder.add(placeholder(importKind.table(), field));
            values.put(field, db.localValue(importKind, content, field));
        }
        if ("uuid".equals(importKind.idField()) && !values.containsKey("uuid")) {
            columns.add("uuid");
            placeholder.add(":uuid");
            values.put("uuid", text(content, "uuid"));
        }
        List<Reference> pending = new ArrayList<>();
        for (Reference v : importKind.references()) {
            if (!content.has(v.key())) continue;
            Long target = db.firstId(v.sql(), text(content, v.key()));
            columns.add(v.column());
            placeholder.add(":" + v.column());
            values.put(v.column(), target);
            // If the reference still points into the void, the target may only come later in this run - then it is
            // caught up in the second pass.
            if (target == null && text(content, v.key()) != null) pending.add(v);
        }
        for (var required : importKind.required().entrySet()) {
            if (!values.containsKey(required.getKey())) {
                columns.add(required.getKey());
                placeholder.add(":" + required.getKey());
                values.put(required.getKey(), required.getValue());
            }
        }
        if (columns.isEmpty()) return false;
        if (db.ownerScoped(importKind.table())) {
            columns.add("workspace_id");
            placeholder.add(":workspace_id");
            values.put("workspace_id", db.newOwner(importKind.table()).orElse(null));
        }

        var q = db.em().createNativeQuery("INSERT INTO " + importKind.table()
                + " (" + String.join(", ", columns) + ") VALUES (" + String.join(", ", placeholder) + ")");
        values.forEach(q::setParameter);
        q.executeUpdate();
        if (PAGE_ROUTE_COLUMNS.containsKey(importKind.table())) {
            rememberOpenRoute(importKind, importKind.idField().equals("uuid")
                    ? db.idToIdentifier(importKind.table(), text(content, "uuid"))
                    : db.idOfKind(importKind, text(content, importKind.idField())), values, content);
        }
        if (!pending.isEmpty()) {
            Long newId = importKind.idField().equals("uuid")
                    ? db.idToIdentifier(importKind.table(), text(content, "uuid"))
                    : db.idOfKind(importKind, text(content, importKind.idField()));
            for (Reference v : pending) {
                if (newId != null) {
                    run.pendingReferences.add(new Pending(importKind.table(), newId, v, text(content, v.key())));
                }
            }
        }
        logger.info("{} '{}' created", importKind.label(), text(content, importKind.nameField()));
        return true;
    }

    /**
     * A list definition's columns and releases, replaced whole. Replaced rather than merged for the same reason the
     * mapping entries are: a column removed at the source would otherwise stand here forever, and a release taken
     * away there would still be granted here - which for a release means a customer keeps seeing a list somebody
     * decided they should not have.
     */
    void writeListShape(Long id, JsonNode content) {
        if (content.has("columns")) {
            db.em().createNativeQuery(
                            "DELETE FROM listmanager_entry_values WHERE column_definition_id IN "
                                    + "(SELECT id FROM listmanager_column_definitions "
                                    + "  WHERE list_definition_id = :id)")
                    .setParameter("id", id).executeUpdate();
            db.em().createNativeQuery(
                            "DELETE FROM listmanager_column_definitions WHERE list_definition_id = :id")
                    .setParameter("id", id).executeUpdate();
            int order = 0;
            for (JsonNode c : content.get("columns")) {
                Long vocabulary = db.idOf("SELECT id FROM mapping_lists WHERE name = :w",
                        text(c, "vocabularyName"));
                if (vocabulary == null && text(c, "vocabularyName") != null) {
                    logger.warn("Column '{}' names the reference list '{}', which is not here -"
                                    + " the column keeps its values and loses the picker",
                            text(c, "columnName"), text(c, "vocabularyName"));
                }
                db.em().createNativeQuery(
                                "INSERT INTO listmanager_column_definitions (list_definition_id, "
                                        + "column_name, column_type, column_size, is_required, "
                                        + "default_value, display_order, is_searchable, "
                                        + "validation_regex, validation_message, mapping_field, "
                                        + "mapping_description, io_type, reference_mapping, "
                                        + "mapping_list_id, created_at, updated_at) "
                                        + "VALUES (:l, :n, :t, :s, :r, :d, :o, :q, :vr, :vm, :mf, "
                                        + ":md, :io, :rm, :ml, now(), now())")
                        .setParameter("l", id)
                        .setParameter("n", text(c, "columnName"))
                        .setParameter("t", text(c, "columnType"))
                        .setParameter("s", intValue(c, "columnSize"))
                        .setParameter("r", c.has("isRequired") && c.get("isRequired").asBoolean(false))
                        .setParameter("d", text(c, "defaultValue"))
                        .setParameter("o", c.has("displayOrder") && !c.get("displayOrder").isNull()
                                ? c.get("displayOrder").asInt() : order)
                        .setParameter("q", !c.has("isSearchable") || c.get("isSearchable").asBoolean(true))
                        .setParameter("vr", text(c, "validationRegex"))
                        .setParameter("vm", text(c, "validationMessage"))
                        .setParameter("mf", text(c, "mappingField"))
                        .setParameter("md", text(c, "mappingDescription"))
                        .setParameter("io", text(c, "ioType") == null ? "CONDITION" : text(c, "ioType"))
                        .setParameter("rm", text(c, "referenceMapping"))
                        .setParameter("ml", vocabulary)
                        .executeUpdate();
                order++;
            }
        }

        if (content.has("releases")) {
            db.em().createNativeQuery(
                            "DELETE FROM listmanager_list_availability WHERE list_definition_id = :id")
                    .setParameter("id", id).executeUpdate();
            for (JsonNode r : content.get("releases")) {
                Long tenant = db.idOf("SELECT id FROM tenants WHERE name = :w", text(r, "tenantName"));
                if (tenant == null) {
                    logger.warn("The list is released to tenant '{}', which is not here -"
                            + " that release is left out", text(r, "tenantName"));
                    continue;
                }
                Long group = db.idOf("SELECT id FROM app_groups WHERE name = :w", text(r, "groupName"));
                if (group == null && text(r, "groupName") != null) {
                    /*
                     * A release to a group this installation does not have would otherwise widen silently to the
                     * whole tenant - the opposite of what it says. Left out instead.
                     */
                    logger.warn("The list is released to group '{}' of tenant '{}', which is not"
                            + " here - that release is left out", text(r, "groupName"),
                            text(r, "tenantName"));
                    continue;
                }
                db.em().createNativeQuery(
                                "INSERT INTO listmanager_list_availability (list_definition_id, "
                                        + "tenant_id, group_id, origin, created_at) "
                                        + "VALUES (:l, :t, :g, 'IMPORT', now())")
                        .setParameter("l", id)
                        .setParameter("t", tenant)
                        .setParameter("g", group)
                        .executeUpdate();
            }
        }
    }

    /**
     * Entries and menu roles are REPLACED, not merged. Merging sounds more careful but is wrong: an entry deleted at
     * the source would stay standing forever, and nobody could ever make a list shorter.
     */
    void writeAttachments(String area, Long id, JsonNode content) {
        if (area.equals("mapping-lists") && content.has("items")) {
            db.em().createNativeQuery("DELETE FROM mapping_item_source_values "
                            + "WHERE mapping_item_id IN (SELECT id FROM mapping_items WHERE mapping_list_id = :id)")
                    .setParameter("id", id).executeUpdate();
            db.em().createNativeQuery("DELETE FROM mapping_items WHERE mapping_list_id = :id")
                    .setParameter("id", id).executeUpdate();
            int rang = 0;
            for (JsonNode n : content.get("items")) {
                db.em().createNativeQuery(
                        "INSERT INTO mapping_items (mapping_list_id, source_value, display_value, "
                                + "text_value, sort_order, is_active, background_color, text_color, "
                                + "icon_name, icon_color, icon_display_mode, custom_renderer, custom_style) "
                                + "VALUES (:l, :q, :a, :t, :r, :k, :bg, :tc, :in, :ic, :im, :cr, :cs)")
                        .setParameter("l", id)
                        .setParameter("q", text(n, "sourceValue"))
                        .setParameter("a", text(n, "displayValue"))
                        .setParameter("t", text(n, "textValue"))
                        .setParameter("r", n.has("sortOrder") && !n.get("sortOrder").isNull()
                                ? n.get("sortOrder").asInt() : rang)
                        .setParameter("k", !n.has("isActive") || n.get("isActive").asBoolean(true))
                        .setParameter("bg", text(n, "backgroundColor"))
                        .setParameter("tc", text(n, "textColor"))
                        .setParameter("in", text(n, "iconName"))
                        .setParameter("ic", text(n, "iconColor"))
                        .setParameter("im", text(n, "iconDisplayMode"))
                        .setParameter("cr", text(n, "customRenderer"))
                        .setParameter("cs", text(n, "customStyle"))
                        .executeUpdate();
                /*
                 * The other spellings of the same value. Without them a country list arrives here knowing 250 and not
                 * that FR and FRA are the same country - and stops matching records it matched at the source, with
                 * nothing on any screen to say why.
                 */
                if (n.has("sourceValues") && n.get("sourceValues").isArray()
                        && n.get("sourceValues").size() > 0) {
                    /*
                     * The row just inserted. max(id) is exact here and only here: every item of this list was deleted
                     * a few lines above and they are re-inserted one after another inside this transaction, so the
                     * highest id of this list is the one from this iteration.
                     */
                    Number itemId = (Number) db.em().createNativeQuery(
                                    "SELECT max(id) FROM mapping_items WHERE mapping_list_id = :l")
                            .setParameter("l", id).getSingleResult();
                    for (JsonNode spelling : n.get("sourceValues")) {
                        if (spelling.isNull() || spelling.asText().isEmpty()) {
                            continue;
                        }
                        db.em().createNativeQuery(
                                        "INSERT INTO mapping_item_source_values "
                                                + "(mapping_item_id, source_value) VALUES (:i, :v)")
                                .setParameter("i", itemId.longValue())
                                .setParameter("v", spelling.asText())
                                .executeUpdate();
                    }
                }
                rang++;
            }
        }
        if (area.equals("list-definitions")) {
            writeListShape(id, content);
        }
        // Only when the file says: a file from before roles travelled leaves this environment's roles as they are.
        if (area.equals("applications") && content.has("roles")) {
            db.em().createNativeQuery("DELETE FROM application_roles WHERE application_id = :id")
                    .setParameter("id", id).executeUpdate();
            for (JsonNode n : content.get("roles")) {
                db.em().createNativeQuery(
                        "INSERT INTO application_roles (application_id, role) VALUES (:id, :r)")
                        .setParameter("id", id).setParameter("r", n.asText()).executeUpdate();
            }
        }
        // Same rule: without "roles" in the file the roles here stay untouched.
        if (area.equals("menu") && content.has("roles")) {
            db.em().createNativeQuery("DELETE FROM menu_item_roles WHERE menu_item_id = :id")
                    .setParameter("id", id).executeUpdate();
            for (JsonNode n : content.get("roles")) {
                db.em().createNativeQuery(
                        "INSERT INTO menu_item_roles (menu_item_id, role) VALUES (:id, :r)")
                        .setParameter("id", id).setParameter("r", n.asText()).executeUpdate();
            }
        }
    }

    /** Script including content - the released version, as with pages. */
    String importScript(JsonNode content, String user) {
        String name = text(content, "name");
        if (name == null) return "skipped";
        String contentText = text(content, "content");
        Long id = db.idToName("scripts", name);
        boolean fresh = id == null;
        if (fresh) {
            db.em().createNativeQuery(
                    "INSERT INTO scripts (name, description, category, language, active_version, "
                            + "current_version, created_at, created_by) "
                            + "VALUES (:n, :b, :k, :s, 1, 1, now(), :a)")
                    .setParameter("n", name).setParameter("b", text(content, "description"))
                    .setParameter("k", text(content, "category"))
                    .setParameter("s", text(content, "language"))
                    .setParameter("a", user).executeUpdate();
            id = db.idToName("scripts", name);
            if (id == null) return "skipped";
        } else if (Objects.equals(normal(db.scriptContent(id)), normal(contentText))) {
            return "unchanged";
        }
        Number highest = (Number) db.em().createNativeQuery(
                "SELECT coalesce(max(version_number), 0) FROM script_versions WHERE script_id = :s")
                .setParameter("s", id).getSingleResult();
        int version = highest.intValue() + 1;
        db.em().createNativeQuery(
                "INSERT INTO script_versions (script_id, version_number, content, active, draft, "
                        + "created_at, created_by, comment) "
                        + "VALUES (:s, :v, :c, true, false, now(), :a, :k)")
                .setParameter("s", id).setParameter("v", version).setParameter("c", contentText)
                .setParameter("a", user)
                .setParameter("k", "imported from the repository").executeUpdate();
        db.em().createNativeQuery(
                "UPDATE scripts SET active_version = :v, current_version = :v WHERE id = :s")
                .setParameter("v", version).setParameter("s", id).executeUpdate();
        return fresh ? "created" : "changed";
    }

    void update(ImportKind importKind, Long id, JsonNode content) {
        List<String> assignments = new ArrayList<>();
        Map<String, Object> values = new LinkedHashMap<>();
        for (String field : importKind.fields()) {
            // uuid stays when it is the key; where a kind is keyed otherwise (datasets by name) the environment
            // adopts the origin's uuid - from then on a rename at the origin finds its dataset here.
            if (!content.has(field) || (field.equals("uuid") && importKind.idField().equals("uuid"))) continue;
            assignments.add(field + " = " + placeholder(importKind.table(), field));
            values.put(field, db.localValue(importKind, content, field));
        }
        for (Reference v : importKind.references()) {
            if (!content.has(v.key())) continue;
            Long target = db.firstId(v.sql(), text(content, v.key()));
            assignments.add(v.column() + " = :" + v.column());
            values.put(v.column(), target);
            if (target == null && text(content, v.key()) != null) {
                run.pendingReferences.add(new Pending(importKind.table(), id, v, text(content, v.key())));
            }
        }
        if (assignments.isEmpty()) return;
        var q = db.em().createNativeQuery(
                "UPDATE " + importKind.table() + " SET " + String.join(", ", assignments) + " WHERE id = :id");
        values.forEach(q::setParameter);
        q.setParameter("id", id);
        q.executeUpdate();
        rememberOpenRoute(importKind, id, values, content);
    }
}
