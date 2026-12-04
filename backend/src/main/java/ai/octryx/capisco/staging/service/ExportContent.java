package ai.octryx.capisco.staging.service;

import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Exports translations with glossaries, published page layouts and workflow graphs. */
final class ExportContent {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    private final ExportDb db;

    ExportContent(ExportDb db) {
        this.db = db;
    }

    /**
     * The translations - the ExportKind that was completely MISSING from the export until now. Every text of the UI
     * stands in the database, not in the source code.
     */
    /** term -> translation of one language (missing table = no glossary yet). */
    @SuppressWarnings("unchecked")
    Map<String, Object> glossary(String language) {
        Map<String, Object> terms = new TreeMap<>();
        try {
            for (Object[] g : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT term, translation FROM translation_glossary WHERE language_code = :l")
                    .setParameter("l", language).getResultList()) {
                terms.put(String.valueOf(g[0]), g[1]);
            }
        } catch (Exception noTable) {
            // Before the first start of a release with the glossary the table does not exist.
        }
        return terms;
    }

    @SuppressWarnings("unchecked")
    void collectTranslations(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT language_code, language_name, is_active, is_default FROM languages")
                    .getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("languageCode", z[0]);
                o.put("languageName", z[1]);
                o.put("isActive", z[2]);
                o.put("isDefault", z[3]);
                // The glossary belongs to its language: the terms the machine translator must use.
                Map<String, Object> terms = glossary(String.valueOf(z[0]));
                if (!terms.isEmpty()) o.put("glossary", terms);
                files.put("languages/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("languages");
            logger.warn("Languages not exported: {}", e.getMessage());
        }
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT namespace_key, display_name, description, is_public, is_active "
                            + "FROM translation_namespaces").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("namespaceKey", z[0]);
                o.put("displayName", z[1]);
                o.put("description", z[2]);
                o.put("isPublic", z[3]);
                o.put("isActive", z[4]);
                files.put("translation-namespaces/" + fileName(z[0]) + ".json",
                        MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("translation-namespaces");
            logger.warn("Translation areas not exported: {}", e.getMessage());
        }
        try {
            // Bundled by namespace and language; the keys inside a file sorted (TreeMap), so that the diff stays
            // stable. The bundling runs over a pair of values and not over a composed text - otherwise the split
            // would hang on a separator that could occur in the name of a namespace.
            Map<Block, Map<String, Object>> perFile = new TreeMap<>(
                    Comparator.comparing(Block::area).thenComparing(Block::language));
            // The state of a translation travels as two short key lists per file, not as a column per entry: which
            // entries a person wrote ("manual" - a synchronisation never overwrites them) and which are outdated (the
            // English source changed after the translation). The fingerprint itself is recomputed in the target
            // environment; 64 hex characters per entry would bury every diff.
            Map<String, String> englishHash = new HashMap<>();
            Map<Block, java.util.TreeSet<String>> manual = new HashMap<>();
            Map<Block, java.util.TreeSet<String>> outdated = new HashMap<>();
            List<Object[]> rows = (List<Object[]>) db.em().createNativeQuery(
                    "SELECT namespace, language_code, translation_key, translation_value, status, source_hash "
                            + "FROM translation_entries ORDER BY namespace, language_code, translation_key")
                    .getResultList();
            for (Object[] z : rows) {
                if ("en".equals(String.valueOf(z[1]))) {
                    englishHash.put(String.valueOf(z[2]),
                            ai.octryx.capisco.i18n.model.TranslationStatus.hash(z[3] == null ? "" : String.valueOf(z[3])));
                }
            }
            for (Object[] z : rows) {
                Block block = new Block(String.valueOf(z[0]), String.valueOf(z[1]));
                perFile.computeIfAbsent(block, k -> new TreeMap<>()).put(String.valueOf(z[2]), z[3]);
                if ("manual".equals(z[4])) manual.computeIfAbsent(block, k -> new java.util.TreeSet<>()).add(String.valueOf(z[2]));
                String source = englishHash.get(String.valueOf(z[2]));
                if (!"en".equals(String.valueOf(z[1])) && z[5] != null && source != null && !source.equals(z[5])) {
                    outdated.computeIfAbsent(block, k -> new java.util.TreeSet<>()).add(String.valueOf(z[2]));
                }
            }
            for (var e : perFile.entrySet()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("namespace", e.getKey().area());
                o.put("languageCode", e.getKey().language());
                o.put("entries", e.getValue());
                if (manual.containsKey(e.getKey())) o.put("manual", manual.get(e.getKey()));
                if (outdated.containsKey(e.getKey())) o.put("outdated", outdated.get(e.getKey()));
                files.put("translations/" + fileName(e.getKey().area())
                                + "." + fileName(e.getKey().language()) + ".json",
                        MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("translations");
            logger.warn("Translations not exported: {}", e.getMessage());
        }
    }

    /**
     * Pages without their layout would be worthless - the layout IS the page. Only the published version is exported:
     * drafts are working states and do not belong in another environment.
     */
    @SuppressWarnings("unchecked")
    void collectPageVersions(Map<String, String> files, Set<String> failed) {
        try {
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT p.uuid, v.version, v.layout_json FROM appbuilder_page p "
                            + "JOIN appbuilder_page_version v ON v.page_id = p.id AND v.version = p.active_version "
                            + "WHERE p.uuid IS NOT NULL").getResultList();
            // Which dataset a tile queries is stored as a local id. Everything else in staging travels by name, and
            // an id means nothing in the next environment - see LayoutReferences for what that cost.
            Map<Long, String> datasetNameList = new java.util.HashMap<>();
            for (Object[] d : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT id, name FROM datasets WHERE name IS NOT NULL").getResultList()) {
                datasetNameList.put(((Number) d[0]).longValue(), String.valueOf(d[1]));
            }
            // The same for the reference lists a column is mapped through.
            Map<Long, String> listUuids = new java.util.HashMap<>();
            for (Object[] l : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT id, uuid FROM mapping_lists WHERE uuid IS NOT NULL").getResultList()) {
                listUuids.put(((Number) l[0]).longValue(), String.valueOf(l[1]));
            }
            Map<Long, String> pageUuids = db.idMap("SELECT id, uuid FROM appbuilder_page WHERE uuid IS NOT NULL");
            Map<Long, String> dialogUuids = db.idMap("SELECT id, uuid FROM appbuilder_dialog_definition WHERE uuid IS NOT NULL");
            Map<Long, String> themeNames = db.idMap("SELECT id, concat('theme:', name) FROM appbuilder_themes");
            Map<Long, String> workflowUuids = db.idMap("SELECT id, uuid FROM workflows WHERE uuid IS NOT NULL");
            for (Object[] z : rows) {
                Map<String, Object> object = new TreeMap<>();
                object.put("pageUuid", z[0]);
                // No "version": every environment counts its publications itself, so it differed between any two of
                // them and turned each export from elsewhere into dozens of meaningless changes. The import never
                // used it.
                object.put("layout", LayoutReferences.idsToStable(stableLayout(z[2] == null ? null : String.valueOf(z[2]),
                        datasetNameList, listUuids, pageUuids, dialogUuids, workflowUuids), "themeId", themeNames));
                files.put("pages/layout/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add("pages/layout");
            logger.warn("Page structure not exported: {}", e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    void collectFlowVersions(Map<String, String> files, Set<String> failed) {
        try {
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT w.uuid, v.version, v.nodes_data, v.edges_data FROM workflows w "
                            + "JOIN workflow_versions v ON v.workflow_id = w.id AND v.version = w.current_version "
                            + "WHERE w.uuid IS NOT NULL").getResultList();
            Map<Long, String> sourceUuids = db.idMap("SELECT id, uuid FROM datasources WHERE uuid IS NOT NULL");
            Map<Long, String> workflowUuids = db.idMap("SELECT id, uuid FROM workflows WHERE uuid IS NOT NULL");
            for (Object[] z : rows) {
                Map<String, Object> object = new TreeMap<>();
                object.put("workflowUuid", z[0]);
                // A node's data source and a sub-workflow node's workflow by uuid, as everywhere else. No "version" -
                // counted per environment, see the page layouts.
                object.put("nodes", z[2] == null ? null
                        : stableNodes(String.valueOf(z[2]), sourceUuids, workflowUuids));
                object.put("edges", z[3]);
                files.put("workflows/graph/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add("workflows/graph");
            logger.warn("Flow structure not exported: {}", e.getMessage());
        }
    }
}
