package ai.octryx.capisco.staging.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Imports page layouts, workflow graphs and schema models with references resolved for here. */
final class ImportLayouts {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    private final ImportDb db;
    private final ImportRun run;

    ImportLayouts(ImportDb db, ImportRun run) {
        this.db = db;
        this.run = run;
    }

    /** A schema model arriving from another environment. The model travels; the plan and the run do not. */
    String schemaModel(JsonNode content, String user, List<String> hints) {
        String uuid = text(content, "uuid");
        String name = text(content, "name");
        if (uuid == null || name == null) {
            return "skipped";
        }
        JsonNode objects = content.get("objects");
        if (objects == null || !objects.isArray() || objects.isEmpty()) {
            hints.add("schema model '" + name + "': the file carries no objects, so it was not"
                    + " imported - an empty model reports every object of every environment as"
                    + " unclaimed.");
            return "skipped";
        }

        String datasourceName = text(content, "datasourceName");
        Long datasourceId = datasourceName == null ? null : db.idToName("datasources", datasourceName);
        if (datasourceName != null && datasourceId == null) {
            hints.add("schema model '" + name + "': the data source '" + datasourceName
                    + "' does not exist here. The model is kept - plan it against whichever"
                    + " data source this environment uses for that schema.");
        }

        String json = objects.toString();
        Long existing = db.idToIdentifier("schema_model", uuid);
        if (existing == null) {
            db.em().createNativeQuery("""
                INSERT INTO schema_model (uuid, name, description, datasource_id, schema_name,
                        objects, content_hash, adopted_from, created_by)
                VALUES (:uuid, :name, :description, :ds, :schema, CAST(:objects AS jsonb),
                        :hash, :from, :actor)
                """)
                .setParameter("uuid", uuid)
                .setParameter("name", name)
                .setParameter("description", text(content, "description"))
                // -1 rather than null: the column is NOT NULL, and a model whose source is not here is still worth
                // having. It is picked in the screen before anything is planned.
                .setParameter("ds", datasourceId == null ? -1L : datasourceId)
                .setParameter("schema", text(content, "schemaName"))
                .setParameter("objects", json)
                .setParameter("hash", text(content, "contentHash"))
                .setParameter("from", datasourceName)
                .setParameter("actor", user)
                .executeUpdate();
            return "created";
        }

        String here = String.valueOf(db.em().createNativeQuery(
                "SELECT content_hash FROM schema_model WHERE id = :id")
                .setParameter("id", existing).getSingleResult());
        if (here.equals(text(content, "contentHash"))) {
            return "unchanged";
        }
        /*
         * A new version rather than an overwrite. "When did this change and to what" is asked right after something
         * stops matching, and an import is exactly the moment it changes.
         */
        int version = ((Number) db.em().createNativeQuery(
                "SELECT coalesce(max(version), 0) + 1 FROM schema_model_version"
                        + " WHERE model_uuid = :uuid")
                .setParameter("uuid", uuid).getSingleResult()).intValue();
        db.em().createNativeQuery("""
            INSERT INTO schema_model_version (model_uuid, version, objects, content_hash, note,
                    changed_by)
            VALUES (:uuid, :version, CAST(:objects AS jsonb), :hash, :note, :actor)
            """)
            .setParameter("uuid", uuid).setParameter("version", version)
            .setParameter("objects", json)
            .setParameter("hash", text(content, "contentHash"))
            .setParameter("note", "Arrived by staging import")
            .setParameter("actor", user).executeUpdate();
        db.em().createNativeQuery("""
            UPDATE schema_model SET name = :name, description = :description,
                   schema_name = :schema, objects = CAST(:objects AS jsonb), content_hash = :hash
             WHERE id = :id
            """)
            .setParameter("name", name).setParameter("description", text(content, "description"))
            .setParameter("schema", text(content, "schemaName"))
            .setParameter("objects", json).setParameter("hash", text(content, "contentHash"))
            .setParameter("id", existing).executeUpdate();
        return "aktualisiert";
    }

    /** Page layout. Without mirroring as a DRAFT: what the users see then does not change in passing. */
    String pageLayout(JsonNode content, String user, boolean publish) {
        String uuid = text(content, "pageUuid");
        Long pageId = db.idToIdentifier("appbuilder_page", uuid);
        if (pageId == null) {
            return "skipped";
        }
        String layout = layoutForHere(text(content, "layout"));
        if (layout == null) return "skipped";
        if (sameLayout(pageId, layout)) {
            return "unchanged";
        }
        Number highestMajor = (Number) db.em().createNativeQuery(
                "SELECT coalesce(max(major_version), 0) FROM appbuilder_page_version WHERE page_id = :p")
                .setParameter("p", pageId).getSingleResult();
        Number highest = (Number) db.em().createNativeQuery(
                "SELECT coalesce(max(version), 0) FROM appbuilder_page_version WHERE page_id = :p")
                .setParameter("p", pageId).getSingleResult();
        // Published versions count in thousands (major * 1000) - that is how the editor does it, and the
        // synchronisation invents no special form for it.
        int fresh = publish ? (highestMajor.intValue() + 1) * 1000 : highest.intValue() + 1;
        int major = publish ? highestMajor.intValue() + 1 : fresh / 1000;
        db.em().createNativeQuery(
                "INSERT INTO appbuilder_page_version (page_id, version, major_version, minor_version, "
                        + "layout_json, is_published, created_at, published_at, author, comment) "
                        + "VALUES (:p, :v, :mj, 0, :l, :pub, now(), :pa, :a, :k)")
                .setParameter("p", pageId).setParameter("v", fresh).setParameter("mj", major)
                .setParameter("l", layout).setParameter("pub", publish)
                .setParameter("pa", publish
                        ? java.sql.Timestamp.valueOf(java.time.LocalDateTime.now()) : null)
                .setParameter("a", user)
                .setParameter("k", "imported from the repository").executeUpdate();
        if (publish) {
            db.em().createNativeQuery("UPDATE appbuilder_page SET active_version = :v, "
                            + "published_at = now(), published_by = :a WHERE id = :p")
                    .setParameter("v", fresh).setParameter("a", user)
                    .setParameter("p", pageId).executeUpdate();
        } else {
            db.em().createNativeQuery("UPDATE appbuilder_page SET draft_version = :v WHERE id = :p")
                    .setParameter("v", fresh).setParameter("p", pageId).executeUpdate();
        }
        return "changed";
    }

    /** Flow layout - draft or released, exactly as with pages. */
    String flowStructure(JsonNode content, String user, boolean publish) {
        String uuid = text(content, "workflowUuid");
        Long id = db.idToIdentifier("workflows", uuid);
        if (id == null) return "skipped";
        String nodes = nodesForHere(text(content, "nodes"));
        if (sameGraph(id, nodes, text(content, "edges"))) {
            return "unchanged";
        }

        Number highest = (Number) db.em().createNativeQuery(
                "SELECT coalesce(max(version), 0) FROM workflow_versions WHERE workflow_id = :w")
                .setParameter("w", id).getSingleResult();
        int fresh = highest.intValue() + 1;
        db.em().createNativeQuery(
                "INSERT INTO workflow_versions (workflow_id, version, draft, nodes_data, edges_data, "
                        + "created_at, created_by, comment) "
                        + "VALUES (:w, :v, :d, cast(:n as jsonb), cast(:e as jsonb), now(), :a, :k)")
                .setParameter("w", id).setParameter("v", fresh).setParameter("d", !publish)
                .setParameter("n", nodes).setParameter("e", text(content, "edges"))
                .setParameter("a", user).setParameter("k", "imported from the repository")
                .executeUpdate();
        db.em().createNativeQuery("UPDATE workflows SET "
                        + (publish ? "current_version" : "draft_version") + " = :v WHERE id = :w")
                .setParameter("v", fresh).setParameter("w", id).executeUpdate();
        return "changed";
    }

    /**
     * A layout as this environment has to store it. The repository names the dataset a tile queries; here it is an
     * id.
     */
    @SuppressWarnings("unchecked")
    String layoutForHere(String layout) {
        if (layout == null) return null;
        Map<String, Long> byName = new java.util.HashMap<>();
        ImportOwnerScope scope = run.scope.get();
        // Global first, then the workspace's own: an own dataset of the same name wins.
        String visible = scope == null ? "" : " AND " + scope.datasetScope()
                + " ORDER BY CASE WHEN workspace_id IS NULL THEN 0 ELSE 1 END, id DESC";
        for (Object[] d : (List<Object[]>) db.em().createNativeQuery(
                "SELECT id, name FROM datasets WHERE name IS NOT NULL" + visible).getResultList()) {
            byName.put(String.valueOf(d[1]), ((Number) d[0]).longValue());
        }
        // During a comparison a dataset renamed in the repository is found by its new name already - the pull renames
        // it before the layouts.
        run.renamedDatasets.get().forEach(byName::putIfAbsent);
        java.util.Set<String> isMissing = LayoutReferences.missingNames(layout, byName);
        if (!isMissing.isEmpty()) {
            // Not silently left as a name: a tile whose dataset this environment does not have would query nothing,
            // and nobody would know why.
            logger.warn("Page layout points at datasets that do not exist here: {}", isMissing);
        }
        Map<String, Long> lists = db.mappingListIds();
        java.util.Set<String> withoutList = LayoutReferences.brokenMappings(
                layout, lists, new java.util.HashSet<>(lists.values()));
        if (!withoutList.isEmpty()) {
            logger.warn("Page layout maps columns through reference lists that do not exist here: {}", withoutList);
        }
        String out = LayoutReferences.mappingToIds(LayoutReferences.toIds(layout, byName), lists);
        out = LayoutReferences.stableToIds(out, "datasetId", byName, false);
        out = LayoutReferences.stableToIds(out, "themeId", db.stableIds("SELECT concat('theme:', name), id FROM appbuilder_themes"), false);
        Map<String, Long> pageIdsByUuid = db.stableIds("SELECT uuid, id FROM appbuilder_page WHERE uuid IS NOT NULL");
        out = LayoutReferences.stableToIds(out, "pageId", pageIdsByUuid, true);
        // detailPageId, modelsPageId ...: strings in the layout, strings again here
        out = LayoutReferences.stableToIds(out, LayoutReferences.PAGE_KEYS, pageIdsByUuid, false);
        Map<String, Long> dialogs = db.stableIds("SELECT uuid, id FROM appbuilder_dialog_definition WHERE uuid IS NOT NULL");
        out = LayoutReferences.stableToIds(out, "requestDialogId", dialogs, true);
        out = LayoutReferences.stableToIds(out, "responseDialogId", dialogs, true);
        // workflowId, startWorkflowId, workflow_id: strings in a layout
        out = LayoutReferences.stableToIds(out, LayoutReferences.WORKFLOW_KEYS, db.workflowIds(), false);
        out = LayoutReferences.appbuilderPathsToIds(out, pageIdsByUuid);
        return out;
    }

    /** A workflow graph's nodes with data sources by local id again. */
    String nodesForHere(String nodes) {
        if (nodes == null) return null;
        String out = LayoutReferences.stableToIds(nodes, "dataSourceId",
                db.stableIds("SELECT uuid, id FROM datasources WHERE uuid IS NOT NULL"), true);
        // A sub-workflow node names its workflow as a JSON number - and gets one back.
        return LayoutReferences.stableToIds(out, LayoutReferences.WORKFLOW_KEYS, db.workflowIds(), true);
    }

    boolean sameLayout(Long pageId, String layout) {
        try {
            Object local = db.em().createNativeQuery(
                    "SELECT v.layout_json FROM appbuilder_page p "
                            + "JOIN appbuilder_page_version v ON v.page_id = p.id AND v.version = p.active_version "
                            + "WHERE p.id = :p").setParameter("p", pageId).getSingleResult();
            return Objects.equals(normal(String.valueOf(local)), normal(layout));
        } catch (Exception e) {
            return false;
        }
    }

    /** Like {@link #sameLayout} - the comparison before the draft. */
    boolean sameGraph(Long flowId, String node, String edges) {
        try {
            Object[] local = (Object[]) db.em().createNativeQuery(
                    "SELECT cast(v.nodes_data as text), cast(v.edges_data as text) FROM workflows w "
                            + "JOIN workflow_versions v ON v.workflow_id = w.id AND v.version = w.current_version "
                            + "WHERE w.id = :w").setParameter("w", flowId).getSingleResult();
            return Objects.equals(normal(String.valueOf(local[0])), normal(node))
                    && Objects.equals(normal(String.valueOf(local[1])), normal(edges));
        } catch (Exception e) {
            return false;
        }
    }
}
