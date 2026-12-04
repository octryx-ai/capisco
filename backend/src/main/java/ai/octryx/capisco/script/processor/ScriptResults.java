package ai.octryx.capisco.script.processor;

import java.util.HashMap;
import java.util.Map;

/** Builds the result maps every processor returns: success+output or success=false+error. */
public final class ScriptResults {

    private ScriptResults() {
    }

    public static Map<String, Object> success(Map<String, Object> output) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", true);
        result.put("output", output);
        return result;
    }

    public static Map<String, Object> error(String errorMessage) {
        Map<String, Object> result = new HashMap<>();
        result.put("success", false);
        result.put("error", errorMessage);
        return result;
    }
}
