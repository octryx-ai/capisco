package ai.octryx.capisco.moduleapi;

import java.util.List;
import java.util.Map;

/**
 * A module's configuration in a form that travels to another environment; the module writes its own rows.
 * Configuration, not content, unless the module carries content with environment-independent identities and leaves running to {@code publish}.
 */
public interface ModuleConfiguration {

    /**
     * Where this module's files live, under {@code modules/} in the repository.
     * A short name - the module's own is the obvious one.
     */
    String configurationFolder();

    /**
     * The configuration by relative path (below the module's folder, ending in {@code .json}); the platform writes
     * each file with sorted keys so equal configurations export identically. Leave out timestamps and surrogate ids,
     * which would make every export differ or point at different rows elsewhere.
     */
    Map<String, Map<String, Object>> exportConfiguration();

    /**
     * Writes one file back into this installation, after a person has approved the difference; the module decides what it means.
     *
     * @param path the same relative path {@link #exportConfiguration()} uses
     * @param content what stood in the file
     * @param actor who is importing
     * @param publish whether what arrives should go live; the importing person's decision, never the module's
     * @return {@code "created"}, {@code "changed"}, {@code "unchanged"} or {@code "skipped"}, a skip optionally followed by {@code ": reason"}
     */
    String applyConfiguration(String path, Map<String, Object> content, String actor,
                              boolean publish);

    /**
     * What this module still needs from this environment (values that never travel), as {@code kind}, {@code id}, {@code name}, {@code missing} and optional {@code link}.
     * Default: nothing.
     */
    default List<Map<String, Object>> needsAttention() {
        return List.of();
    }
}
