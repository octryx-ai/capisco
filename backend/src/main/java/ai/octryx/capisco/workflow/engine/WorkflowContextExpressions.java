package ai.octryx.capisco.workflow.engine;

import java.time.LocalDateTime;
import java.util.Collection;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Value conversion, ${...} placeholder resolution and step entries used by the engine. */
final class WorkflowContextExpressions {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)\\}");

    private WorkflowContextExpressions() {
    }

    static Map<String, Object> step(String nodeType, String nodeId, String status, String message) {
        Map<String, Object> step = new HashMap<>();
        step.put("nodeType", nodeType);
        step.put("nodeId", nodeId);
        step.put("status", status);
        step.put("message", message);
        step.put("timestamp", LocalDateTime.now().toString());
        return step;
    }

    static String nodeType(Map<String, Object> node) {
        Object type = node.get("type");
        return type != null ? String.valueOf(type) : "unknown";
    }

    static String asString(Object value) {
        return value != null ? String.valueOf(value) : null;
    }

    static String firstNonBlank(String... values) {
        for (String value : values) {
            if (value != null && !value.isBlank()) {
                return value;
            }
        }
        return null;
    }

    static Object firstNonNull(Object... values) {
        for (Object value : values) {
            if (value != null) {
                return value;
            }
        }
        return null;
    }

    static Long toLong(Object value) {
        if (value == null) {
            return null;
        }
        if (value instanceof Number n) {
            return n.longValue();
        }
        try {
            return Long.parseLong(String.valueOf(value));
        } catch (NumberFormatException e) {
            return null;
        }
    }

    static Integer toInt(Object value) {
        if (value == null) {
            return 0;
        }
        if (value instanceof Number n) {
            return n.intValue();
        }
        try {
            return (int) Double.parseDouble(String.valueOf(value));
        } catch (NumberFormatException e) {
            return 0;
        }
    }

    static double toDouble(Object value) {
        if (value instanceof Number n) {
            return n.doubleValue();
        }
        try {
            return Double.parseDouble(String.valueOf(value));
        } catch (Exception e) {
            return Double.NaN;
        }
    }

    /** Dotted path lookup; numeric parts index into lists ("entries.0.field"). */
    @SuppressWarnings("unchecked")
    static Object getNestedValue(Map<String, Object> context, String path) {
        Object current = context;
        for (String part : path.split("\\.")) {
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
        }
        return current;
    }

    static String interpolate(String input, Map<String, Object> context) {
        if (input == null) {
            return null;
        }
        Matcher matcher = PLACEHOLDER.matcher(input);
        StringBuilder sb = new StringBuilder();
        while (matcher.find()) {
            Object value = getNestedValue(context, matcher.group(1));
            matcher.appendReplacement(sb, Matcher.quoteReplacement(value != null ? String.valueOf(value) : ""));
        }
        matcher.appendTail(sb);
        return sb.toString();
    }

    /** A "${path}" or a bare variable path resolves to its value; anything else stays as given. */
    static Object resolveValue(Object raw, Map<String, Object> vars) {
        if (raw instanceof String s) {
            String trimmed = s.trim();
            if (trimmed.startsWith("${") && trimmed.endsWith("}")) {
                return getNestedValue(vars, trimmed.substring(2, trimmed.length() - 1));
            }
            Object direct = getNestedValue(vars, trimmed);
            return direct != null ? direct : raw;
        }
        return raw;
    }

    /** Value of a placeholder, a variable name or a dotted path. */
    static Object valueFromPath(String source, Map<String, Object> vars) {
        String path = source.trim();
        if (path.startsWith("${") && path.endsWith("}")) {
            path = path.substring(2, path.length() - 1);
        }
        return getNestedValue(vars, path);
    }

    /**
     * Resolves a response/queue template. A value that is exactly one placeholder resolving to a list
     * or map keeps that structure; everything else is interpolated text.
     */
    static Object resolveTemplate(Object template, Map<String, Object> context) {
        if (template instanceof String s) {
            Object structured = structuredPlaceholder(s, context);
            return structured != null ? structured : interpolate(s, context);
        } else if (template instanceof Map<?, ?> map) {
            Map<String, Object> resolved = new HashMap<>();
            map.forEach((k, v) -> resolved.put(String.valueOf(k), resolveTemplate(v, context)));
            return resolved;
        } else if (template instanceof List<?> list) {
            return list.stream().map(item -> resolveTemplate(item, context)).toList();
        }
        return template;
    }

    private static Object structuredPlaceholder(String s, Map<String, Object> context) {
        String t = s.trim();
        if (!t.startsWith("${") || !t.endsWith("}") || t.indexOf("${", 2) >= 0) return null;
        Object value = getNestedValue(context, t.substring(2, t.length() - 1));
        return value instanceof Map<?, ?> || value instanceof Collection<?> ? value : null;
    }
}
