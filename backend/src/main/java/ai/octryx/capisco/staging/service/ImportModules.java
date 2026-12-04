package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import ai.octryx.capisco.staging.service.StagingImportService.Difference;
import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Compares and applies the configuration files of installed modules. */
final class ImportModules {

    private final List<ModuleConfiguration> moduleConfigurations;

    ImportModules(List<ModuleConfiguration> moduleConfigurations) {
        this.moduleConfigurations = moduleConfigurations;
    }

    /**
     * The module a file under {@code modules/<module>/...} belongs to, or null. Null is a normal answer, not a fault:
     * a repository filled by an installation that has a module this one does not still carries that module's folder,
     * and those files are skipped rather than refused.
     */
    ModuleConfiguration moduleFor(String path) {
        for (ModuleConfiguration module : moduleConfigurations) {
            if (path.startsWith("modules/" + module.configurationFolder() + "/")) return module;
        }
        return null;
    }

    /**
     * What one module file would change - worked out WITHOUT asking the module. The module already says what its
     * configuration is; the file says what it should be.
     */
    Difference moduleDifference(String path, JsonNode content) {
        ModuleConfiguration module = moduleFor(path);
        if (module == null) {
            /*
             * Grouped under the module the file names, not under a bare "modules". A repository from an installation
             * that has a module this one does not brings all of that module's files at once, and they belong together
             * in the preview - one heading somebody can take in, rather than a scatter of paths.
             */
            String[] parts = path.split("/", 3);
            String named = parts.length > 1 ? "modules/" + parts[1] : "modules";
            return new Difference(named, parts.length > 2 ? parts[2] : path,
                    parts.length > 2 ? parts[2] : path, "unknown", List.of(),
                    "moduleNotInstalled");
        }
        String within = withinModule(path, module);
        String kind = "modules/" + module.configurationFolder();
        Map<String, Object> present;
        try {
            present = module.exportConfiguration().get(within);
        } catch (Exception e) {
            return new Difference(kind, within, within, "unreadable", List.of(),
                    "unreadable", e.getMessage());
        }
        if (present == null) {
            List<String> fields = new ArrayList<>();
            content.fieldNames().forEachRemaining(fields::add);
            java.util.Collections.sort(fields);
            return new Difference(kind, within, within, "new", fields, "willCreate");
        }
        /*
         * Compared as trees, not as strings. A module hands back objects; the file went through JSON on the way to
         * the repository.
         */
        JsonNode here = MAPPER.valueToTree(present);
        List<String> differing = new ArrayList<>();
        TreeSet<String> fields = new TreeSet<>();
        content.fieldNames().forEachRemaining(fields::add);
        here.fieldNames().forEachRemaining(fields::add);
        for (String field : fields) {
            JsonNode there = content.get(field);
            JsonNode mine = here.get(field);
            if (!sameValue(there, mine)) differing.add(field);
        }
        return differing.isEmpty()
                ? new Difference(kind, within, within, "present", List.of(), "unchanged")
                : new Difference(kind, within, within, "changed", differing, "settingsChanged");
    }

    /** Hands one file to its module. The module decides what it means. */
    String moduleApply(String path, JsonNode content, String user, boolean publish,
                               List<String> hints) {
        ModuleConfiguration module = moduleFor(path);
        if (module == null) {
            // Named, not passed over. The preview says the same thing, but whoever reads only the result of the
            // import has to be able to see that a file was left alone and why.
            String[] parts = path.split("/", 3);
            hints.add(path + ": the module '" + (parts.length > 1 ? parts[1] : "?")
                    + "' is not installed here, so nothing knows what this file means");
            return "skipped";
        }
        Map<String, Object> object = MAPPER.convertValue(content,
                new com.fasterxml.jackson.core.type.TypeReference<Map<String, Object>>() { });
        String result = module.applyConfiguration(withinModule(path, module), object, user,
                publish);
        String answer = result == null ? "skipped" : result.trim();
        /*
         * A skip may say why, after a colon. Without the reason a skipped file looks the same whether the module
         * could not place it or nobody looked - and the second is what somebody has to be able to rule out.
         */
        int colon = answer.indexOf(':');
        if (colon > 0) {
            hints.add(path + ": " + answer.substring(colon + 1).trim());
            answer = answer.substring(0, colon).trim();
        }
        return switch (answer) {
            case "created" -> "created";
            case "changed" -> "changed";
            case "unchanged" -> "unchanged";
            default -> "skipped";
        };
    }
}
