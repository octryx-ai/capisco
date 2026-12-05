package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.workflow.service.ClientRunInput;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.Collection;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The run input of a workflow button that needs approval, built when the request is raised and the same way the grid
 * builds a direct run: the first row (cut to {@code workflowFields}), the dialog inputs, the button's fixed values
 * ({@code workflowInput}) and all rows with their count. The approval stores it, the approver sees it and exactly
 * this input runs after the approval.
 */
final class ApprovalWorkflowInput {

    private static final ObjectMapper MAPPER = new ObjectMapper();

    /**
     * What the request names: rows, dialog inputs, page parameters and page filters come from the browser, the
     * signed-in user and their roles from the server.
     */
    record RequestContext(List<Map<String, Object>> rows, Map<String, Object> inputs,
                          Map<String, String> params, Map<String, String> filters,
                          String username, Collection<String> roles) {
    }

    private ApprovalWorkflowInput() {
    }

    /**
     * Builds the input from the button as stored in the layout. Every placeholder of {@code workflowInput} becomes
     * exactly one JSON value, so a parameter can never add keys; the result has no engine control keys.
     */
    static Map<String, Object> capture(JsonNode button, RequestContext request) {
        List<String> fields = fieldList(button.path("workflowFields").asText(""));
        List<Map<String, Object>> rows = request.rows() != null ? request.rows() : List.of();
        Map<String, Object> row = rows.isEmpty() || rows.get(0) == null ? Map.of() : rows.get(0);

        Map<String, Object> input = new LinkedHashMap<>(restrict(row, fields));
        if (request.inputs() != null) input.putAll(request.inputs());
        input.putAll(fixedValues(button, row, request));
        List<Map<String, Object>> restricted = new ArrayList<>();
        for (Map<String, Object> r : rows) restricted.add(restrict(r != null ? r : Map.of(), fields));
        input.put("rows", restricted);
        input.put("rowCount", rows.size());
        return ClientRunInput.withoutControlKeys(input);
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> fixedValues(JsonNode button, Map<String, Object> row, RequestContext request) {
        JsonNode raw = button.get("workflowInput");
        if (raw == null || raw.isNull() || raw.asText().isBlank()) return Map.of();
        String template = raw.isTextual() ? raw.asText() : raw.toString();
        String label = button.path("label").asText(button.path("id").asText(""));
        JsonNode parsed;
        try {
            parsed = MAPPER.readTree(ActionTemplate.json(template, name -> value(name, row, request)));
        } catch (Exception e) {
            throw new IllegalArgumentException("The fixed values of button \"" + label
                    + "\" are not a valid JSON object: " + e.getMessage());
        }
        if (parsed == null || !parsed.isObject()) {
            throw new IllegalArgumentException("The fixed values of button \"" + label
                    + "\" are not a valid JSON object");
        }
        return MAPPER.convertValue(parsed, Map.class);
    }

    /** The server decides who is signed in; other user details are not taken from the browser and stay empty. */
    private static Object value(String name, Map<String, Object> row, RequestContext request) {
        if (name.startsWith("param.")) return entry(request.params(), name.substring("param.".length()));
        if (name.startsWith("filter.")) return entry(request.filters(), name.substring("filter.".length()));
        if (name.startsWith("input.")) return entry(request.inputs(), name.substring("input.".length()));
        if (name.equals("user.username")) return request.username();
        if (name.equals("user.roles")) return request.roles() != null ? String.join(",", request.roles()) : "";
        if (name.startsWith("user.")) return null;
        return row.get(name);
    }

    private static Object entry(Map<String, ?> values, String key) {
        return values != null ? values.get(key) : null;
    }

    private static Map<String, Object> restrict(Map<String, Object> row, List<String> fields) {
        if (fields.isEmpty()) return new LinkedHashMap<>(row);
        Map<String, Object> compact = new LinkedHashMap<>();
        for (String f : fields) {
            if (row.containsKey(f)) compact.put(f, row.get(f));
        }
        return compact;
    }

    private static List<String> fieldList(String csv) {
        List<String> out = new ArrayList<>();
        for (String f : csv.split(",")) {
            if (!f.isBlank()) out.add(f.trim());
        }
        return out;
    }
}
