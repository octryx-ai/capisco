package ai.octryx.capisco.staging.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Values this environment still has to fill in: variables and connections without address or login. */
final class StagingConfigurationGaps {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    private final List<ModuleConfiguration> moduleConfigurations;
    private final ImportConnections connections;
    private final ImportDb db;
    private final ImportModules modules;

    StagingConfigurationGaps(ImportConnections connections, ImportDb db, ImportModules modules,
                     List<ModuleConfiguration> moduleConfigurations) {
        this.connections = connections;
        this.db = db;
        this.modules = modules;
        this.moduleConfigurations = moduleConfigurations;
    }

    /**
     * Open values of this environment: variables without a value and connections without an address or a login. That
     * is the list the form fills in.
     */
    @SuppressWarnings("unchecked")
    Map<String, Object> openValues() {
        List<Map<String, Object>> variables = new ArrayList<>();
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT name, description, secret FROM environment_variable "
                            + "WHERE value IS NULL OR value = '' ORDER BY name").getResultList()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("name", z[0]);
                m.put("description", z[1]);
                m.put("secret", z[2]);
                variables.add(m);
            }
        } catch (Exception ignored) {
            // Without a table there is also nothing to report.
        }

        List<Map<String, Object>> connections = new ArrayList<>();
        try {
            // Incomplete means: something is missing without which no connection comes about - address, user or
            // secret.
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT id, name, connection_url, host, port, database, username, "
                            + "password_encrypted, use_custom_url FROM datasources "
                            // Databases only: a DynamoDB or Redis source has no host and no password by nature, that
                            // one does not count as incomplete here.
                            + "WHERE source_type IN ('DATABASE', 'EXTERNAL_DATABASE') AND ("
                            + "      (use_custom_url = true AND (connection_url IS NULL OR connection_url = '')) "
                            + "   OR (use_custom_url = false AND (host IS NULL OR host = '' OR port IS NULL "
                            + "        OR database IS NULL OR database = '')) "
                            + "   OR username IS NULL OR username = '' "
                            + "   OR password_encrypted IS NULL OR password_encrypted = '') "
                            + "ORDER BY name").getResultList()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("kind", "datasources");
                m.put("id", z[0]);
                m.put("name", z[1]);
                List<String> missing = new ArrayList<>();
                boolean ownAddress = Boolean.TRUE.equals(z[8]);
                if (ownAddress && empty(z[2])) missing.add("connectionUrl");
                if (!ownAddress) {
                    if (empty(z[3])) missing.add("host");
                    if (z[4] == null) missing.add("port");
                    if (empty(z[5])) missing.add("database");
                }
                if (empty(z[6])) missing.add("username");
                if (empty(z[7])) missing.add("password");
                m.put("missing", missing);
                connections.add(m);
            }
        } catch (Exception ignored) {
            // No data source table: then no report either.
        }
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT id, name, base_url, auth_mode, secret, username FROM service_connection "
                            + "ORDER BY name").getResultList()) {
                List<String> missing = new ArrayList<>();
                if (empty(z[2]) || String.valueOf(z[2]).contains("${")) missing.add("baseUrl");
                String kind = String.valueOf(z[3]);
                if (!"NONE".equals(kind) && empty(z[4])) missing.add("secret");
                if ("BASIC".equals(kind) && empty(z[5])) missing.add("username");
                if (missing.isEmpty()) continue;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("kind", "service-connections");
                m.put("id", z[0]);
                m.put("name", z[1]);
                m.put("missing", missing);
                connections.add(m);
            }
        } catch (Exception ignored) {
            // as above
        }

        // Columns mapped through a reference list that does not exist here. The page still renders - with raw codes,
        // or with another list's texts and icons where the id happens to hit one - so nobody notices unless it stands
        // here.
        List<Map<String, Object>> mappings = new ArrayList<>();
        try {
            Map<String, Long> lists = db.mappingListIds();
            java.util.Set<Long> present = new java.util.HashSet<>(lists.values());
            Map<String, Long> pageIdsByUuid = db.stableIds("SELECT uuid, id FROM appbuilder_page WHERE uuid IS NOT NULL");
            Map<String, Long> dialogs = db.stableIds("SELECT uuid, id FROM appbuilder_dialog_definition WHERE uuid IS NOT NULL");
            Map<String, Map<String, Long>> layoutRefs = new LinkedHashMap<>();
            layoutRefs.put("pageId", pageIdsByUuid);
            LayoutReferences.PAGE_KEYS.forEach(k -> layoutRefs.put(k, pageIdsByUuid));
            Map<String, Long> workflowIdsByKey = db.workflowIds();
            LayoutReferences.WORKFLOW_KEYS.forEach(k -> layoutRefs.put(k, workflowIdsByKey));
            layoutRefs.put("themeId", db.stableIds("SELECT concat('theme:', name), id FROM appbuilder_themes"));
            layoutRefs.put("requestDialogId", dialogs);
            layoutRefs.put("responseDialogId", dialogs);
            layoutRefs.put("datasetId", db.stableIds("SELECT name, id FROM datasets WHERE name IS NOT NULL"));
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT p.uuid, p.name, v.layout_json FROM appbuilder_page p "
                            + "JOIN appbuilder_page_version v ON v.page_id = p.id AND v.version = p.active_version "
                            + "ORDER BY p.name").getResultList()) {
                String lay = z[2] == null ? null : String.valueOf(z[2]);
                java.util.Set<String> broken = LayoutReferences.brokenMappings(lay, lists, present);
                // Page links, page-query datasets and action dialogs the same way: a link to a page that is not here
                // jumps nowhere - or, before the ids travelled as uuids, to whichever page had that number.
                Map<String, Object> extra = new LinkedHashMap<>();
                for (var ref : layoutRefs.entrySet()) {
                    java.util.Set<String> isMissing = LayoutReferences.brokenKey(lay, ref.getKey(),
                            ref.getValue(), new java.util.HashSet<>(ref.getValue().values()));
                    if (!isMissing.isEmpty()) extra.put(ref.getKey(), new ArrayList<>(isMissing));
                }
                if (broken.isEmpty() && extra.isEmpty()) continue;
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("kind", "pages/layout");
                m.put("id", z[0]);
                m.put("name", z[1]);
                m.put("missingMappingLists", new ArrayList<>(broken));
                m.put("missingReferences", extra);
                mappings.add(m);
            }
            for (Object[] theme : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT id, name, tokens FROM appbuilder_themes ORDER BY name").getResultList()) {
                var missing = LayoutReferences.brokenMappings(String.valueOf(theme[2]), lists, present);
                if (!missing.isEmpty()) mappings.add(Map.of("kind", "themes", "id", theme[0],
                        "name", theme[1], "missingMappingLists", new ArrayList<>(missing)));
            }
        } catch (Exception ignored) {
            // as above
        }

        /*
         * What the installed modules still need from this environment (ModuleConfiguration .needsAttention): values
         * that never travel, e.g. the settings of a process server's resource that arrived by name and kind only.
         * Listed with the connections, because they are the same kind of work - an address that belongs here - and
         * the page renders them without knowing the module.
         */
        List<Map<String, Object>> modules = new ArrayList<>();
        for (ModuleConfiguration module : moduleConfigurations) {
            try {
                for (Map<String, Object> open : module.needsAttention()) {
                    Map<String, Object> m = new LinkedHashMap<>(open);
                    m.putIfAbsent("kind", "modules/" + module.configurationFolder());
                    m.put("module", module.configurationFolder());
                    modules.add(m);
                }
            } catch (Exception e) {
                logger.warn("Module '{}' could not say what it still needs: {}", module.configurationFolder(),
                        e.getMessage());
            }
        }
        connections.addAll(modules);

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("variables", variables);
        result.put("connections", connections);
        result.put("mappingLists", mappings);
        result.put("modules", modules);
        result.put("total", variables.size() + connections.size() + mappings.size());
        return result;
    }
}
