package ai.octryx.capisco.script.controller;

import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.service.ScriptService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.HashMap;
import java.util.Map;

/** Runs scripts on the backend; execution errors are answered as 200 with success=false. */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/scripts")
public class ScriptExecutionController {
    private static final Logger logger = LoggerFactory.getLogger(ScriptExecutionController.class);
    private static final String EXECUTED_ON = "backend-server";

    @Autowired
    private ScriptService scriptService;

    /** Placeholder the frontend calls; it simulates a successful test run. */
    @PostMapping("/{scriptId}/test")
    public ResponseEntity<Map<String, Object>> testScript(@PathVariable Long scriptId,
                                                          @RequestBody Map<String, Object> testData) {
        return ResponseEntity.ok(Map.of(
                "success", true,
                "output", "Script test simulation successful",
                "executionTime", "0.5s"));
    }

    /** Runs ad-hoc script content; metadata is only kept when includeMetadata is true. */
    @PostMapping("/execute")
    public ResponseEntity<Map<String, Object>> executeScript(@RequestBody Map<String, Object> executionRequest) {
        boolean cleanOutput = !executionRequest.containsKey("includeMetadata")
                || !(Boolean) executionRequest.getOrDefault("includeMetadata", false);
        try {
            if (!executionRequest.containsKey("script") || !executionRequest.containsKey("input")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Script content and input data are required");
            }
            String scriptContent = (String) executionRequest.get("script");
            @SuppressWarnings("unchecked")
            Map<String, Object> inputData = (Map<String, Object>) executionRequest.get("input");
            String language = executionRequest.containsKey("language")
                    ? (String) executionRequest.get("language") : "javascript";
            return ResponseEntity.ok(scriptService.executeScript(scriptContent, inputData, language, cleanOutput));
        } catch (Exception e) {
            logger.error("Script execution failed: {}", e.getMessage(), e);
            Map<String, Object> error = errorResult(e);
            if (!cleanOutput) {
                error.put("_executedOn", EXECUTED_ON);
            }
            return ResponseEntity.ok(error);
        }
    }

    @PostMapping("/execute/{scriptId}")
    public ResponseEntity<Map<String, Object>> executeScriptFromDatabase(
            @PathVariable Long scriptId,
            @RequestParam(required = false, defaultValue = "true") boolean cleanOutput,
            @RequestBody(required = false) Map<String, Object> requestBody) {
        try {
            Script script = requireScript(scriptId);
            ScriptVersion version = scriptService.getActiveVersion(scriptId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                            "No active version found for script with ID: " + scriptId));
            Map<String, Object> result = run(script, version, requestBody, cleanOutput, "Script content is empty");
            addScriptMetadata(result, cleanOutput, script, version.getVersionNumber());
            return ResponseEntity.ok(result);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            Map<String, Object> error = errorResult(e);
            if (!cleanOutput) {
                error.put("_executedOn", EXECUTED_ON);
                error.put("_scriptId", scriptId);
            }
            return ResponseEntity.ok(error);
        }
    }

    @PostMapping("/execute/{scriptId}/{versionNumber}")
    public ResponseEntity<Map<String, Object>> executeScriptVersionFromDatabase(
            @PathVariable Long scriptId,
            @PathVariable Integer versionNumber,
            @RequestParam(required = false, defaultValue = "true") boolean cleanOutput,
            @RequestBody(required = false) Map<String, Object> requestBody) {
        try {
            Script script = requireScript(scriptId);
            ScriptVersion version = scriptService.getScriptVersionByNumber(scriptId, versionNumber)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                            "Version " + versionNumber + " not found for script with ID: " + scriptId));
            Map<String, Object> result = run(script, version, requestBody, cleanOutput, "Script content is empty");
            addScriptMetadata(result, cleanOutput, script, versionNumber);
            return ResponseEntity.ok(result);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            Map<String, Object> error = errorResult(e);
            error.put("_executedOn", EXECUTED_ON);
            error.put("_scriptId", scriptId);
            return ResponseEntity.ok(error);
        }
    }

    @PostMapping("/execute/{scriptId}/draft")
    public ResponseEntity<Map<String, Object>> executeDraftScriptFromDatabase(
            @PathVariable Long scriptId,
            @RequestParam(required = false, defaultValue = "true") boolean cleanOutput,
            @RequestBody(required = false) Map<String, Object> requestBody) {
        try {
            Script script = requireScript(scriptId);
            ScriptVersion draft = scriptService.getDraftVersion(scriptId)
                    .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                            "No draft version found for script with ID: " + scriptId));
            Map<String, Object> result = run(script, draft, requestBody, cleanOutput, "Draft script content is empty");
            if (addScriptMetadata(result, cleanOutput, script, draft.getVersionNumber())) {
                @SuppressWarnings("unchecked")
                Map<String, Object> output = (Map<String, Object>) result.get("output");
                output.put("_isDraft", true);
                output.put("_executedOn", EXECUTED_ON);
            }
            return ResponseEntity.ok(result);
        } catch (ResponseStatusException e) {
            throw e;
        } catch (Exception e) {
            Map<String, Object> error = errorResult(e);
            if (!cleanOutput) {
                error.put("_executedOn", EXECUTED_ON);
                error.put("_scriptId", scriptId);
                error.put("_isDraft", true);
            }
            return ResponseEntity.ok(error);
        }
    }

    private Script requireScript(Long scriptId) {
        return scriptService.getScriptById(scriptId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Script not found"));
    }

    private Map<String, Object> run(Script script, ScriptVersion version, Map<String, Object> requestBody,
                                    boolean cleanOutput, String emptyMessage) {
        String content = version.getContent();
        if (content == null || content.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, emptyMessage);
        }
        Map<String, Object> input = requestBody != null ? requestBody : new HashMap<>();
        return scriptService.executeScript(content, input, script.getLanguage(), cleanOutput);
    }

    /** Adds script id/version/name to the output unless cleanOutput; returns whether it did. */
    private static boolean addScriptMetadata(Map<String, Object> result, boolean cleanOutput,
                                             Script script, Integer versionNumber) {
        if (cleanOutput || !(result.get("output") instanceof Map)) {
            return false;
        }
        @SuppressWarnings("unchecked")
        Map<String, Object> output = (Map<String, Object>) result.get("output");
        output.put("_scriptId", script.getId());
        output.put("_scriptVersion", versionNumber);
        output.put("_scriptName", script.getName());
        return true;
    }

    private static Map<String, Object> errorResult(Exception e) {
        Map<String, Object> error = new HashMap<>();
        error.put("success", false);
        error.put("error", e.getMessage());
        return error;
    }
}
