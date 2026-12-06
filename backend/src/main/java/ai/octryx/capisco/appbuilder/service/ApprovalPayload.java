package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Reads and writes the stored payload of an approval request and shapes its API view. */
final class ApprovalPayload {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    private ApprovalPayload() {
    }

    /**
     * {@code workflowInput} is the captured run input of a workflow button; other actions keep the page parameters
     * and filters of the request ({@code page}) for their ${param.x} and ${filter.x}.
     */
    static String write(List<Map<String, Object>> rows, Map<String, Object> inputs,
                        Map<String, Object> workflowInput, ApprovalActionExecutor.PageValues page) {
        try {
            Map<String, Object> payload = new LinkedHashMap<>();
            payload.put("rows", rows != null ? rows : List.of());
            payload.put("inputs", inputs != null ? inputs : Map.of());
            if (workflowInput != null) payload.put("workflowInput", workflowInput);
            else if (page != null) payload.put("page", Map.of("params", page.params(), "filters", page.filters()));
            return MAPPER.writeValueAsString(payload);
        } catch (Exception e) {
            throw new IllegalArgumentException("Payload not serialisable: " + e.getMessage());
        }
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> firstRow(AppBuilderActionApproval a) {
        try {
            JsonNode rows = read(a).path("rows");
            if (rows.isArray() && rows.size() > 0) return MAPPER.convertValue(rows.get(0), Map.class);
        } catch (Exception ignored) {
        }
        return Map.of();
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> inputs(AppBuilderActionApproval a) {
        try {
            JsonNode inputs = read(a).path("inputs");
            if (inputs.isObject()) return MAPPER.convertValue(inputs, Map.class);
        } catch (Exception ignored) {
        }
        return Map.of();
    }

    /** The run input captured with the request, or null for requests raised before inputs were captured. */
    @SuppressWarnings("unchecked")
    static Map<String, Object> workflowInput(AppBuilderActionApproval a) {
        try {
            JsonNode input = read(a).path("workflowInput");
            if (input.isObject()) return MAPPER.convertValue(input, Map.class);
        } catch (Exception ignored) {
        }
        return null;
    }

    /** Page parameters and filters stored with a non-workflow request; none for older requests. */
    @SuppressWarnings("unchecked")
    static ApprovalActionExecutor.PageValues pageValues(AppBuilderActionApproval a) {
        try {
            JsonNode page = read(a).path("page");
            if (page.isObject()) {
                return new ApprovalActionExecutor.PageValues(MAPPER.convertValue(page.path("params"), Map.class),
                        MAPPER.convertValue(page.path("filters"), Map.class));
            }
        } catch (Exception ignored) {
        }
        return ApprovalActionExecutor.PageValues.NONE;
    }

    private static JsonNode read(AppBuilderActionApproval a) throws Exception {
        return MAPPER.readTree(a.getPayloadJson() != null ? a.getPayloadJson() : "{}");
    }

    static String json(Object value) throws Exception {
        return MAPPER.writeValueAsString(value);
    }

    static Map<String, Object> toMap(AppBuilderActionApproval a, boolean canDecide, boolean own) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.getId());
        m.put("pageId", a.getPageId());
        m.put("componentId", a.getComponentId());
        m.put("buttonId", a.getButtonId());
        m.put("buttonLabel", a.getButtonLabel());
        m.put("actionType", a.getActionType());
        m.put("approverRole", a.getApproverRole());
        m.put("requestedBy", a.getRequestedBy());
        m.put("requestedAt", a.getRequestedAt() != null ? a.getRequestedAt().toString() : null);
        m.put("status", a.getStatus() != null ? a.getStatus().name() : null);
        m.put("decidedBy", a.getDecidedBy());
        m.put("decidedAt", a.getDecidedAt() != null ? a.getDecidedAt().toString() : null);
        m.put("decisionComment", a.getDecisionComment());
        m.put("resultJson", a.getResultJson());
        m.put("payloadJson", a.getPayloadJson());
        m.put("canDecide", canDecide);
        m.put("own", own);
        return m;
    }

    static String errorJson(String message) {
        if (message == null) return "{\"error\":null}";
        return "{\"error\":\"" + message.replace("\\", "\\\\").replace("\"", "\\\"") + "\"}";
    }
}
