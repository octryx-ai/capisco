package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.service.ClientRunInput;
import jakarta.servlet.http.HttpServletRequest;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.Map;

/** Request context and response shapes of the internal workflow execution endpoints. */
final class InternalWorkflowRequests {

    private static final String[] PASS_THROUGH = {"status", "pauseReason", "pausedNodeId", "approvalId", "jobId", "scheduledTime",
            "response"};

    private InternalWorkflowRequests() {
    }

    /** The input without engine control keys, both nested under "input" and flattened, plus execution metadata. */
    static Map<String, Object> executionContext(Map<String, Object> inputData, String executionId,
                                                HttpServletRequest request) {
        Map<String, Object> context = new HashMap<>();
        if (inputData != null) {
            Map<String, Object> clean = ClientRunInput.withoutControlKeys(inputData);
            context.put("input", clean);
            context.putAll(clean);
        }
        context.put("executionId", executionId);
        context.put("timestamp", LocalDateTime.now().toString());
        context.put("requestId", request.getHeader("X-Request-ID"));
        context.put("env", new HashMap<String, String>());
        return context;
    }

    static String newExecutionId() {
        return "exec-" + System.currentTimeMillis() + "-" + Integer.toHexString((int) (Math.random() * 0x10000));
    }

    /** Wraps a run result with execution metadata and passes engine status and pause details through. */
    static Map<String, Object> successResponse(Map<String, Object> result, String executionId,
                                               String workflowName, long executionTime) {
        Map<String, Object> response = new HashMap<>();
        response.put("success", result.getOrDefault("success", true));
        response.put("data", result.containsKey("response") ? result.get("response")
                : result.getOrDefault("data", result.get("output")));
        for (String key : PASS_THROUGH) {
            if (result.containsKey(key)) {
                response.put(key, result.get(key));
            }
        }
        response.put("executionId", executionId);
        response.put("workflowName", workflowName);
        response.put("executionTimeMs", executionTime);
        response.put("timestamp", LocalDateTime.now());
        if (result.containsKey("error")) {
            response.put("error", result.get("error"));
            response.put("success", false);
        }
        return response;
    }

    static Map<String, Object> errorResponse(String message, String errorCode, String executionId) {
        Map<String, Object> error = new HashMap<>();
        error.put("success", false);
        error.put("error", message);
        error.put("errorCode", errorCode);
        error.put("executionId", executionId);
        error.put("timestamp", LocalDateTime.now());
        return error;
    }
}
