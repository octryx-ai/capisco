package ai.octryx.capisco.workflow.service;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Fills the approval title and description from the run ({@code ${order.id}} as plain text, never code) and
 * picks the few input values an approver needs to tell requests apart.
 */
final class ApprovalTexts {

    static final String DEFAULT_TITLE = "Workflow Approval Required";
    static final int MAX_SUMMARY_ITEMS = 5;
    /** Fields a workflow lists itself (summaryFields) are all shown, up to this many. */
    static final int MAX_LISTED_SUMMARY_ITEMS = 12;
    private static final int MAX_TITLE_LENGTH = 255;
    private static final int MAX_VALUE_LENGTH = 120;

    private ApprovalTexts() {
    }

    /** The configured title with its placeholders filled; empty after filling falls back to the default. */
    static String title(Map<String, Object> configuration, Map<String, Object> vars) {
        String title = fill(configuration.get("title"), vars);
        if (title == null || title.isBlank()) {
            return DEFAULT_TITLE;
        }
        return title.length() > MAX_TITLE_LENGTH ? title.substring(0, MAX_TITLE_LENGTH - 1) + "…" : title;
    }

    static String description(Map<String, Object> configuration, Map<String, Object> vars) {
        String description = fill(configuration.get("description"), vars);
        return description == null || description.isBlank() ? null : description;
    }

    /**
     * {@code summaryFields} lists paths ({@code "order.id"}) or {@code {label, path}} entries (up to 12); without it
     * the first five scalar inputs are shown. Each entry is {@code {label, value}}.
     */
    static List<Map<String, String>> summary(Map<String, Object> configuration, Map<String, Object> vars,
                                             Map<String, Object> input) {
        List<Map<String, String>> items = new ArrayList<>();
        if (configuration.get("summaryFields") instanceof List<?> fields && !fields.isEmpty()) {
            for (Object field : fields) {
                String path = field instanceof Map<?, ?> m ? text(m.get("path")) : text(field);
                if (path == null || path.isBlank()) continue;
                String label = field instanceof Map<?, ?> m && text(m.get("label")) != null
                        ? text(m.get("label")) : path.substring(path.lastIndexOf('.') + 1);
                Object value = WorkflowValueResolver.value(vars, stripPlaceholder(path));
                if (value != null && items.size() < MAX_LISTED_SUMMARY_ITEMS) {
                    items.add(item(label, value));
                }
            }
            return items;
        }
        if (input != null) {
            for (Map.Entry<String, Object> entry : input.entrySet()) {
                if (items.size() >= MAX_SUMMARY_ITEMS) break;
                Object value = entry.getValue();
                boolean scalar = value instanceof String || value instanceof Number || value instanceof Boolean;
                if (scalar && !entry.getKey().startsWith("_") && !String.valueOf(value).isBlank()) {
                    items.add(item(entry.getKey(), value));
                }
            }
        }
        return items;
    }

    private static Map<String, String> item(String label, Object value) {
        String text = String.valueOf(value);
        Map<String, String> item = new LinkedHashMap<>();
        item.put("label", label);
        item.put("value", text.length() > MAX_VALUE_LENGTH ? text.substring(0, MAX_VALUE_LENGTH - 1) + "…" : text);
        return item;
    }

    private static String fill(Object template, Map<String, Object> vars) {
        String text = text(template);
        return text == null ? null : WorkflowValueResolver.interpolate(text, vars);
    }

    private static String stripPlaceholder(String path) {
        String trimmed = path.trim();
        return trimmed.startsWith("${") && trimmed.endsWith("}") ? trimmed.substring(2, trimmed.length() - 1) : trimmed;
    }

    private static String text(Object value) {
        return value == null ? null : String.valueOf(value);
    }
}
