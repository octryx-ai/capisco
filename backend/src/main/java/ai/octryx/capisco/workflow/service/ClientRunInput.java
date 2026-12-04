package ai.octryx.capisco.workflow.service;

import java.util.LinkedHashMap;
import java.util.Map;

/** Run input that arrives from outside the engine: keys starting with "_" steer the engine and are dropped. */
public final class ClientRunInput {

    /** Prefix of engine control keys such as the dry-run switch and the error markers. */
    public static final String CONTROL_PREFIX = "_";

    private ClientRunInput() {
    }

    /** A copy of the top-level input without control keys; null yields an empty map. */
    public static Map<String, Object> withoutControlKeys(Map<String, Object> input) {
        Map<String, Object> clean = new LinkedHashMap<>();
        if (input != null) {
            input.forEach((key, value) -> {
                if (key != null && !key.startsWith(CONTROL_PREFIX)) {
                    clean.put(key, value);
                }
            });
        }
        return clean;
    }
}
