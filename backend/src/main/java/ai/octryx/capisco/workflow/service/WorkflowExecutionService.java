package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.service.ScriptExecutionService;
import ai.octryx.capisco.script.service.ScriptService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

/**
 * Runs the scripts of script nodes, inline or linked, through the shared script execution service.
 */
@Service
public class WorkflowExecutionService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowExecutionService.class);

    private final ScriptExecutionService scriptExecutionService;
    private final ScriptService scriptService;

    @Autowired
    public WorkflowExecutionService(ScriptExecutionService scriptExecutionService, ScriptService scriptService) {
        this.scriptExecutionService = scriptExecutionService;
        this.scriptService = scriptService;
    }

    /** Runs the active version of a stored script, or its latest when none is active. */
    public Map<String, Object> executeLinkedScript(Long scriptId, Map<String, Object> contextVariables) {
        logger.info("Executing linked script ID {} via centralized ScriptExecutionService", scriptId);
        try {
            Optional<Script> scriptOpt = scriptService.getScriptById(scriptId);
            if (scriptOpt.isEmpty()) {
                logger.error("Script not found with ID: {}", scriptId);
                return error("Script not found with ID: " + scriptId);
            }
            String scriptLanguage = scriptOpt.get().getLanguage() != null ? scriptOpt.get().getLanguage() : "javascript";

            Optional<ScriptVersion> versionOpt = scriptService.getActiveVersion(scriptId);
            if (versionOpt.isEmpty()) {
                versionOpt = scriptService.getLatestScriptVersion(scriptId);
                if (versionOpt.isEmpty()) {
                    logger.error("No versions found for script: {}", scriptId);
                    return error("No versions found for script: " + scriptId);
                }
            }
            logger.info("Retrieved script content for ID: {}, executing as {} script", scriptId, scriptLanguage);
            return executeScriptNode(versionOpt.get().getContent(), scriptLanguage, contextVariables);
        } catch (Exception e) {
            logger.error("Error executing linked script with ID {}: {}", scriptId, e.getMessage(), e);
            return error(e.getMessage());
        }
    }

    /** The script's output map on success, otherwise a map holding only "error". */
    @SuppressWarnings("unchecked")
    public Map<String, Object> executeScriptNode(String scriptContent, String scriptType, Map<String, Object> contextVariables) {
        logger.info("Executing {} script via centralized ScriptExecutionService", scriptType);
        try {
            Map<String, Object> result = scriptExecutionService.executeScript(scriptContent, contextVariables, scriptType);
            if (Boolean.TRUE.equals(result.get("success"))) {
                return result.containsKey("output") ? (Map<String, Object>) result.get("output") : new HashMap<>();
            }
            logger.warn("Script execution failed: {}", result.get("error"));
            return error(result.get("error"));
        } catch (Exception e) {
            logger.error("Error during script execution: {}", e.getMessage(), e);
            return error(e.getMessage());
        }
    }

    private static Map<String, Object> error(Object message) {
        Map<String, Object> errorOutput = new HashMap<>();
        errorOutput.put("error", message);
        return errorOutput;
    }
}
