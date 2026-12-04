package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Exports the modules' own configuration and writes the manifest. */
final class ExportModules {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    private final List<ModuleConfiguration> moduleConfigurations;

    ExportModules(List<ModuleConfiguration> moduleConfigurations) {
        this.moduleConfigurations = moduleConfigurations;
    }

    /**
     * What the installed modules consider their configuration. The module produces the objects, this writes the files
     * - so the repository looks the same whoever filled it, and a module cannot invent its own layout, its own key
     * order, or its own idea of where things go.
     */
    void collectModules(Map<String, String> files, Set<String> failed) {
        for (ModuleConfiguration module : moduleConfigurations) {
            String folder = "modules/" + module.configurationFolder();
            try {
                for (var e : module.exportConfiguration().entrySet()) {
                    files.put(folder + "/" + e.getKey(),
                            MAPPER.writeValueAsString(new TreeMap<>(e.getValue())));
                }
            } catch (Exception e) {
                failed.add(folder);
                logger.warn("Configuration of module '{}' not exported: {}",
                        module.configurationFolder(), e.getMessage());
            }
        }
    }

    /** The folders of the installed modules, for the table of contents. */
    List<String> moduleFolders() {
        List<String> folders = new ArrayList<>();
        for (ModuleConfiguration module : moduleConfigurations) {
            folders.add("modules/" + module.configurationFolder());
        }
        return folders;
    }

    /**
     * Manifest - and not as an accessory. When mirroring, the target environment has to be able to distinguish
     * between two cases that look the same on the files: "the export took this ExportKind along, it is simply empty"
     * and "this ExportKind is missing here".
     */
    void writeTableOfContents(Map<String, String> files, Set<String> failed) {
        Map<String, Integer> perKind = new TreeMap<>();
        for (ExportKind kind : KINDS) perKind.put(kind.folder(), 0);
        for (String folder : FURTHER_KINDS) perKind.put(folder, 0);
        // A module folder is a kind like any other - it has to stand in the manifest, otherwise the target
        // environment cannot tell a module whose configuration is empty from one whose export failed.
        for (String folder : moduleFolders()) perKind.put(folder, 0);
        for (String path : files.keySet()) {
            String folder = StagingExportService.folderOf(path);
            if (perKind.containsKey(folder)) perKind.merge(folder, 1, Integer::sum);
            else {
                // Module files sit one level deeper: modules/<module>/<what>.json
                for (String moduleFolder : perKind.keySet()) {
                    if (moduleFolder.startsWith("modules/") && path.startsWith(moduleFolder + "/")) {
                        perKind.merge(moduleFolder, 1, Integer::sum);
                        break;
                    }
                }
            }
        }
        List<String> covered = new ArrayList<>();
        for (String folder : perKind.keySet()) {
            if (!failed.contains(folder)) covered.add(folder);
        }
        Map<String, Object> o = new TreeMap<>();
        o.put("kinds", covered);
        o.put("counts", perKind);
        o.put("failed", new ArrayList<>(failed));
        o.put("exportedAt", java.time.LocalDateTime.now().toString());
        try {
            files.put("manifest.json", MAPPER.writeValueAsString(o));
        } catch (Exception e) {
            // Without a manifest the target environment falls back to "which folders are there" - and thereby to
            // exactly the guess the manifest protects against. Then rather do not export at all.
            throw new IllegalStateException("Table of contents not written: " + e.getMessage(), e);
        }
    }
}
