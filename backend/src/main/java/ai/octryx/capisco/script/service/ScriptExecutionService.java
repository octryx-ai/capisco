package ai.octryx.capisco.script.service;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import ai.octryx.capisco.script.processor.ScriptProcessor;
import ai.octryx.capisco.script.processor.ScriptResults;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/** Dispatches a script to the processor of its language (JavaScript/TypeScript). */
@Service
public class ScriptExecutionService {

    private static final Logger logger = LoggerFactory.getLogger(ScriptExecutionService.class);
    /** Not shipped: Groovy cannot be sandboxed (it runs with server privileges), Python is not bundled. */
    private static final Map<String, String> NOT_SHIPPED = Map.of(
            "groovy", "Groovy is not available in this build; rewrite the script in JavaScript or TypeScript",
            "python", "Python is not available in this build; use JavaScript or TypeScript");

    @Autowired
    private List<ScriptProcessor> scriptProcessors;

    @Autowired
    private ScriptSecurityConfig securityConfig;

    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData) {
        return executeScript(scriptContent, inputData, "javascript");
    }

    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData, String language) {
        return executeScript(scriptContent, inputData, language, false);
    }

    public Map<String, Object> executeScript(String scriptContent, Map<String, Object> inputData,
                                             String language, boolean cleanOutput) {
        String normalized = normalizeLanguageName(language);
        // Checked before the configuration, so an old setting cannot switch them on or route them to JavaScript.
        if (NOT_SHIPPED.containsKey(normalized)) {
            return ScriptResults.error(NOT_SHIPPED.get(normalized));
        }

        ScriptSecurityConfig.LanguageConfig config = securityConfig.getLanguageConfig(normalized);
        if (config == null || !config.isEnabled()) {
            logger.warn("Script language '{}' is disabled or not configured", normalized);
            return ScriptResults.error("Script language '" + normalized + "' is disabled or not supported");
        }
        ScriptProcessor processor = findProcessorForLanguage(normalized);
        if (processor == null) {
            logger.error("No processor found for language: {}", normalized);
            return ScriptResults.error("No processor available for language: " + normalized);
        }

        try {
            Map<String, Object> result = processor.executeScript(scriptContent, inputData, cleanOutput);
            if (!cleanOutput && result.get("output") instanceof Map) {
                @SuppressWarnings("unchecked")
                Map<String, Object> output = (Map<String, Object>) result.get("output");
                output.put("_executionTimestamp", LocalDateTime.now().toString());
            }
            return result;
        } catch (Exception e) {
            logger.error("Script execution failed: {}", e.getMessage(), e);
            return ScriptResults.error("Error executing " + normalized + " script: " + e.getMessage());
        }
    }

    private static String normalizeLanguageName(String language) {
        if (language == null) {
            return "javascript";
        }
        String normalized = language.toLowerCase().trim();
        return switch (normalized) {
            case "js", "ecmascript" -> "javascript";
            case "ts" -> "typescript";
            case "py", "jython" -> "python";
            case "gvy", "groovy" -> "groovy";
            default -> normalized;
        };
    }

    /** Exact match first; TypeScript and unknown languages fall back to JavaScript. */
    private ScriptProcessor findProcessorForLanguage(String language) {
        for (ScriptProcessor processor : scriptProcessors) {
            if (processor.getLanguageName().equalsIgnoreCase(language)) {
                return processor;
            }
        }
        if (!"javascript".equalsIgnoreCase(language)) {
            for (ScriptProcessor processor : scriptProcessors) {
                if (processor.getLanguageName().equalsIgnoreCase("javascript")) {
                    return processor;
                }
            }
        }
        return null;
    }
}
