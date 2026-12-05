package ai.octryx.capisco.workflow.service;

import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * The one placeholder resolution of all nodes: ${name}, map paths ${step.field}, list positions ${list.0.field}
 * and the reserved ${session.tenant} from the login. {@code ${path|text}} gives text when the value is missing or empty.
 */
public final class WorkflowValueResolver {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)\\}");

    /** {@code ${session.…}} always comes from the engine context, so a request input named "session" cannot set it. */
    private static final String RESERVED_SESSION = "session";
    private static final String CONTEXT_KEY = "_context";

    private WorkflowValueResolver() {
    }

    /** Unknown placeholders become empty text, or their default ({@code ${path|-}}). */
    public static String interpolate(String template, Map<String, Object> variables) {
        if (template == null || variables == null || variables.isEmpty()) {
            return template;
        }
        Matcher m = PLACEHOLDER.matcher(template);
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            Object value = valueOrDefault(variables, m.group(1));
            m.appendReplacement(sb, Matcher.quoteReplacement(value != null ? String.valueOf(value) : ""));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** Value at a dot path, or null when any step is missing. */
    @SuppressWarnings("unchecked")
    public static Object value(Map<String, Object> variables, String path) {
        if (variables == null || path == null) return null;
        String[] parts = path.trim().split("\\.");
        Object current = variables;
        if (RESERVED_SESSION.equals(parts[0])) {
            Object contextValue = variables.get(CONTEXT_KEY);
            if (!(contextValue instanceof Map)) return null;
            current = ((Map<String, Object>) contextValue).get(RESERVED_SESSION);
            if (current == null) return null;
            parts = java.util.Arrays.copyOfRange(parts, 1, parts.length);
        }
        for (String part : parts) {
            if (current instanceof Map) {
                current = ((Map<String, Object>) current).get(part);
            } else if (current instanceof List<?> list) {
                try {
                    int index = Integer.parseInt(part);
                    if (index < 0 || index >= list.size()) return null;
                    current = list.get(index);
                } catch (NumberFormatException e) {
                    return null;
                }
            } else {
                return null;
            }
            if (current == null) return null;
        }
        return current;
    }

    /** Like {@link #interpolate}, but a value that is exactly one placeholder keeps its type. */
    public static Object resolve(Object raw, Map<String, Object> variables) {
        if (!(raw instanceof String s)) {
            return raw;
        }
        String trimmed = s.trim();
        if (trimmed.startsWith("${") && trimmed.endsWith("}") && trimmed.indexOf("${", 2) < 0) {
            return valueOrDefault(variables, trimmed.substring(2, trimmed.length() - 1));
        }
        return interpolate(s, variables);
    }

    /** The value of {@code path} or {@code path|default}; the default stands in for a missing or blank value. */
    private static Object valueOrDefault(Map<String, Object> variables, String expression) {
        int bar = expression.indexOf('|');
        if (bar < 0) return value(variables, expression);
        Object value = value(variables, expression.substring(0, bar));
        return value == null || String.valueOf(value).isBlank() ? expression.substring(bar + 1) : value;
    }
}
