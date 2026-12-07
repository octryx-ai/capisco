package ai.octryx.capisco.workflow.service;

import java.util.List;
import java.util.Map;

/**
 * Finds the value a data node names: a variable, a dotted path such as {@code load_orders.data} or {@code order.items.0},
 * optionally written as {@code ${...}}. A node result ({@code {success, data: [...]}}) stands for its data list.
 */
final class RunValues {

    private RunValues() {
    }

    static Object find(Map<String, Object> variables, String name) {
        if (variables == null || name == null) return null;
        String path = name.strip();
        if (path.startsWith("${") && path.endsWith("}")) path = path.substring(2, path.length() - 1).strip();
        if (variables.containsKey(path)) return rows(variables.get(path));
        Object current = variables;
        for (String part : path.split("\\.")) {
            if (current instanceof Map<?, ?> map) current = map.get(part);
            else if (current instanceof List<?> list && part.matches("\\d+") && Integer.parseInt(part) < list.size()) current = list.get(Integer.parseInt(part));
            else return null;
        }
        return rows(current);
    }

    /** A node result counts as its data list; anything else as it is. */
    private static Object rows(Object value) {
        if (value instanceof Map<?, ?> map && map.get("data") instanceof List<?> data && map.containsKey("success")) return data;
        return value;
    }
}
