package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.staging.service.StagingImportService.Difference;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** What exists here and no longer in the repository, and rows the repository renamed or adopts. */
final class ImportSurplus {

    private final ImportDb db;
    private final ImportRun run;

    ImportSurplus(ImportDb db, ImportRun run) {
        this.db = db;
        this.run = run;
    }

    /**
     * Menu entries that are the same entry in both installations but carry another uuid here. Why this exists: every
     * installation creates its own menu - the platform's from its migrations (their uuids drawn at random by {@code
     * StableIdBackfill}), a module's at its registration.
     */
    Map<String, Long> menuAdoptions(Map<String, String> files) {
        Map<String, JsonNode> repo = new HashMap<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith("menu/") || !e.getKey().endsWith(".json")) continue;
            try {
                JsonNode c = MAPPER.readTree(e.getValue());
                if (text(c, "uuid") != null) repo.put(text(c, "uuid"), c);
            } catch (Exception ignored) {
                // An unreadable file is reported by the comparison itself.
            }
        }
        if (repo.isEmpty()) return Map.of();
        Map<String, java.util.Deque<Long>> here = new HashMap<>();
        try {
            @SuppressWarnings("unchecked")
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT m.id, m.uuid, m.type, m.path, m.title, a.name, p.title FROM menu_items m "
                            + "LEFT JOIN applications a ON a.id = m.application_id "
                            + "LEFT JOIN menu_items p ON p.id = m.parent_id ORDER BY m.id").getResultList();
            for (Object[] z : rows) {
                String uuid = z[1] == null ? null : String.valueOf(z[1]);
                if (uuid != null && repo.containsKey(uuid)) continue;
                String key = menuKey(z[2], z[3], z[4], z[5], z[6]);
                here.computeIfAbsent(key, k -> new java.util.ArrayDeque<>()).add(((Number) z[0]).longValue());
            }
        } catch (Exception e) {
            return Map.of();
        }
        Map<String, Long> adopted = new HashMap<>();
        Map<String, Long> pageIdsByUuid = null;
        for (var e : new java.util.TreeMap<>(repo).entrySet()) {
            if (db.idToIdentifier("menu_items", e.getKey()) != null) continue;
            JsonNode c = e.getValue();
            JsonNode parent = text(c, "parentUuid") == null ? null : repo.get(text(c, "parentUuid"));
            // A page route travels by the page's uuid; here it is stored by id.
            String path = text(c, "path");
            if (path != null && path.contains("/appbuilder/")) {
                if (pageIdsByUuid == null) pageIdsByUuid = db.pageIds();
                path = LayoutReferences.appbuilderPathsToIds(path, pageIdsByUuid);
            }
            String key = menuKey(text(c, "type"), path, text(c, "title"), text(c, "applicationName"),
                    parent == null ? null : text(parent, "title"));
            java.util.Deque<Long> candidates = here.get(key);
            if (candidates != null && !candidates.isEmpty()) adopted.put(e.getKey(), candidates.poll());
        }
        return adopted;
    }

    Map<String, Long> renamedDatasets(Map<String, String> files) {
        Map<String, Long> renamed = new HashMap<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith("datasets/") || !e.getKey().endsWith(".json")) continue;
            try {
                JsonNode c = MAPPER.readTree(e.getValue());
                String uuid = text(c, "uuid");
                String name = text(c, "name");
                if (uuid == null || name == null) continue;
                Long here = db.idToIdentifier("datasets", uuid);
                if (here != null && !name.equals(db.nameOf("datasets", here))) renamed.put(name, here);
            } catch (Exception ignored) {
                // An unreadable file is reported by the comparison itself.
            }
        }
        return renamed;
    }

    Map<String, Long> renamedSources(Map<String, String> files) {
        Map<String, Long> renamed = new HashMap<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith("datasources/") || !e.getKey().endsWith(".json")) continue;
            try {
                JsonNode c = MAPPER.readTree(e.getValue());
                String uuid = text(c, "uuid");
                String name = text(c, "name");
                if (uuid == null || name == null) continue;
                Long here = db.idToIdentifier("datasources", uuid);
                if (here != null && !name.equals(db.nameOf("datasources", here))) renamed.put(name, here);
            } catch (Exception ignored) {
                // An unreadable file is reported by the comparison itself.
            }
        }
        return renamed;
    }

    /**
     * What exists here and no longer in the repository. That is the part without which a synchronisation only means
     * "add": whoever removes a page on the test environment wants to be rid of it on the target too.
     */
    List<Difference> surplus(Map<String, String> files) {
        List<Difference> allEntries = new ArrayList<>();
        Set<String> covered = coveredKinds(files);
        for (Stored b : STORED_VARIANTS) {
            if (!covered.contains(b.area())) continue;
            Set<String> inRepo = identifiersInRepo(files, b);
            Set<Long> renamedHere = new HashSet<>(run.renamedSources.get().values());
            Set<Long> renamedDatasetsHere = new HashSet<>(run.renamedDatasets.get().values());
            Set<Long> adoptedHere = new HashSet<>(run.adoptedMenus.get().values());
            Set<Long> registeredHere = registeredByModules(b);
            for (Object[] z : db.localRows(b)) {
                String identifier = z[0] == null ? null : String.valueOf(z[0]);
                if (identifier == null || inRepo.contains(identifier)) continue;
                // A module's own menu and application: its registration's, never the mirror's.
                if (registeredHere.contains(((Number) z[2]).longValue())) continue;
                // The same entry under the repository's uuid: the import adopts it, it is not removed.
                if ("menu".equals(b.area()) && adoptedHere.contains(((Number) z[2]).longValue())) continue;
                // Renamed in the repository, not gone: the pull renames it.
                if ("datasources".equals(b.area()) && renamedHere.contains(((Number) z[2]).longValue())) continue;
                if ("datasets".equals(b.area()) && renamedDatasetsHere.contains(((Number) z[2]).longValue())) continue;
                allEntries.add(new Difference(b.area(), identifier,
                        z[1] == null ? identifier : String.valueOf(z[1]),
                        "obsolete", List.of(), "onlyHere"));
            }
        }
        for (TextBlock block : surplusTranslations(files)) {
            allEntries.add(new Difference("translations", block.label(), block.label(),
                    "obsolete", List.of(), "onlyHere"));
        }
        return allEntries;
    }

    /**
     * Translation blocks that exist here and no longer in the repository. Why this does not run over {@link
     * #STORED_VARIANTS}: there every kind has ONE identifier column.
     */
    List<TextBlock> surplusTranslations(Map<String, String> files) {
        if (!coveredKinds(files).contains("translations")) return List.of();

        Set<TextBlock> inRepo = new HashSet<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith("translations/") || !e.getKey().endsWith(".json")) continue;
            try {
                JsonNode content = MAPPER.readTree(e.getValue());
                String area = text(content, "namespace");
                String language = text(content, "languageCode");
                // The identifier comes out of the CONTENT, not out of the file name: the export sanitises both names
                // for the file system and is therefore not reversible.
                if (area != null && language != null) inRepo.add(new TextBlock(area, language));
            } catch (Exception ignored) {
                // An unreadable file was already reported above. Here it means: this block counts as not present in
                // the repository - and therefore nothing belonging to it is deleted either.
                return List.of();
            }
        }

        List<TextBlock> surplus = new ArrayList<>();
        for (TextBlock local : translationBlocksHere()) {
            if (!inRepo.contains(local)) surplus.add(local);
        }
        return surplus;
    }

    /** The namespace/language pairs for which texts exist here. */
    @SuppressWarnings("unchecked")
    List<TextBlock> translationBlocksHere() {
        try {
            List<TextBlock> blocks = new ArrayList<>();
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT namespace, language_code FROM translation_entries "
                            + "GROUP BY namespace, language_code ORDER BY namespace, language_code")
                    .getResultList()) {
                if (z[0] != null && z[1] != null) {
                    blocks.add(new TextBlock(String.valueOf(z[0]), String.valueOf(z[1])));
                }
            }
            return blocks;
        } catch (Exception unreadableFile) {
            return List.of();
        }
    }

    /**
     * Kinds that the export covered - see manifest.json in the repository. This set decides about deletions, and only
     * about those.
     */
    Set<String> coveredKinds(Map<String, String> files) {
        String index = files.get("manifest.json");
        if (index != null) {
            try {
                JsonNode readEntries = MAPPER.readTree(index);
                Set<String> kinds = new HashSet<>();
                for (JsonNode n : readEntries.withArray("kinds")) kinds.add(n.asText());
                for (JsonNode n : readEntries.withArray("failed")) kinds.remove(n.asText());
                return kinds;
            } catch (Exception ignored) {
                // Broken manifest: rather delete less than too much.
            }
        }
        // Older repository without a manifest: only kinds for which files exist. An empty kind then stays untouched -
        // not pretty, but the alternative would be to delete because of a failed export.
        Set<String> kinds = new HashSet<>();
        for (String path : files.keySet()) {
            if (path.contains("/")) kinds.add(path.substring(0, path.lastIndexOf('/')));
        }
        return kinds;
    }

    Set<String> identifiersInRepo(Map<String, String> files, Stored b) {
        Set<String> identifiers = new HashSet<>();
        for (var e : files.entrySet()) {
            if (!e.getKey().startsWith(b.area() + "/") || !e.getKey().endsWith(".json")) continue;
            try {
                String k = text(MAPPER.readTree(e.getValue()), b.fileField());
                if (k != null) identifiers.add(k);
            } catch (Exception ignored) {
                // An unreadable file was already reported above.
            }
        }
        return identifiers;
    }

    /**
     * Rows of this kind that a module's registration writes here: the application of an installed module and the
     * section and items {@link ModuleRegistry} created for it (recognised by the identity it derives from the module
     * id and path). Why a mirror leaves them alone: a source that does not have a module carries none of its menu
     * entries and not its application.
     */
    @SuppressWarnings("unchecked")
    Set<Long> registeredByModules(Stored b) {
        Set<Long> ids = new HashSet<>();
        try {
            if ("applications".equals(b.area())) {
                for (Object id : db.em().createNativeQuery(
                        "SELECT id FROM applications WHERE module_id IS NOT NULL").getResultList()) {
                    ids.add(((Number) id).longValue());
                }
            } else if ("menu".equals(b.area())) {
                for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                        "SELECT m.id, m.uuid, m.type, m.path, a.module_id FROM menu_items m "
                                + "JOIN applications a ON a.id = m.application_id "
                                + "WHERE a.module_id IS NOT NULL").getResultList()) {
                    String uuid = z[1] == null ? null : String.valueOf(z[1]);
                    String module = String.valueOf(z[4]);
                    boolean section = "section".equalsIgnoreCase(String.valueOf(z[2]))
                            && ModuleRegistry.sectionUuid(module).equals(uuid);
                    boolean item = z[3] != null && ModuleRegistry.itemUuid(module, String.valueOf(z[3])).equals(uuid);
                    if (section || item) ids.add(((Number) z[0]).longValue());
                }
            }
        } catch (Exception e) {
            // No module column (an older schema): no module rows to protect.
            return Set.of();
        }
        return ids;
    }
}
