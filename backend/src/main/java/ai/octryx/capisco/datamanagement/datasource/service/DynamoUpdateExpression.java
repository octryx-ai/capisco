package ai.octryx.capisco.datamanagement.datasource.service;

import software.amazon.awssdk.services.dynamodb.model.AttributeValue;
import software.amazon.awssdk.services.dynamodb.model.UpdateItemRequest;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * An UPDATE_ITEM expression with its placeholders, and the map paths it needs to exist. Every name and
 * value travels as a placeholder ({@code #n0}, {@code :v0}), never as text inside the expression.
 */
record DynamoUpdateExpression(String expression, Map<String, String> names, Map<String, AttributeValue> values,
                              List<List<String>> parents, int setCount, int removeCount) {

    UpdateItemRequest request(String table, Map<String, AttributeValue> key) {
        var b = UpdateItemRequest.builder()
                .tableName(table).key(key).updateExpression(expression).expressionAttributeNames(names);
        if (!values.isEmpty()) b.expressionAttributeValues(values);
        return b.build();
    }

    /** Builds "SET #n0.#n1 = :v0, #n2 = :v1 REMOVE #n3.#n4" from the set/remove lists. */
    static DynamoUpdateExpression of(Object set, Object remove) {
        List<Map<String, Object>> sets = clauses(set, "set");
        List<Map<String, Object>> removes = clauses(remove, "remove");
        if (sets.isEmpty() && removes.isEmpty()) {
            throw new IllegalArgumentException("UPDATE_ITEM needs at least one entry in 'set' or 'remove'");
        }
        Map<String, String> names = new LinkedHashMap<>();
        Map<String, AttributeValue> values = new LinkedHashMap<>();
        List<List<String>> parents = new ArrayList<>();
        List<String> setParts = new ArrayList<>();
        for (Map<String, Object> clause : sets) {
            List<String> path = path(clause.get("path"));
            if (!clause.containsKey("value")) throw new IllegalArgumentException("Every 'set' entry needs a value");
            String placeholder = ":v" + values.size();
            values.put(placeholder, DynamoAttributes.toAttribute(clause.get("value")));
            setParts.add(pathExpression(path, names) + " = " + placeholder);
            addParents(path, parents);
        }
        List<String> removeParts = new ArrayList<>();
        for (Map<String, Object> clause : removes) {
            List<String> path = path(clause.get("path"));
            removeParts.add(pathExpression(path, names));
            addParents(path, parents);
        }
        StringBuilder expression = new StringBuilder();
        if (!setParts.isEmpty()) expression.append("SET ").append(String.join(", ", setParts));
        if (!removeParts.isEmpty()) {
            if (expression.length() > 0) expression.append(' ');
            expression.append("REMOVE ").append(String.join(", ", removeParts));
        }
        return new DynamoUpdateExpression(expression.toString(), names, values, parents,
                setParts.size(), removeParts.size());
    }

    /** {@code SET #n0.#n1 = if_not_exists(#n0.#n1, :empty)} - creates an empty map only where none is. */
    static DynamoUpdateExpression createMapIfMissing(List<String> path) {
        Map<String, String> names = new LinkedHashMap<>();
        String target = pathExpression(path, names);
        return new DynamoUpdateExpression("SET " + target + " = if_not_exists(" + target + ", :empty)", names,
                Map.of(":empty", AttributeValue.builder().m(Map.of()).build()), List.of(), 1, 0);
    }

    private static void addParents(List<String> path, List<List<String>> parents) {
        for (int i = 1; i < path.size(); i++) {
            List<String> parent = path.subList(0, i);
            if (!parents.contains(parent)) parents.add(List.copyOf(parent));
        }
    }

    private static String pathExpression(List<String> path, Map<String, String> names) {
        List<String> parts = new ArrayList<>();
        for (String name : path) {
            String placeholder = "#n" + names.size();
            names.put(placeholder, name);
            parts.add(placeholder);
        }
        return String.join(".", parts);
    }

    @SuppressWarnings("unchecked")
    private static List<Map<String, Object>> clauses(Object value, String field) {
        if (value == null) return List.of();
        if (value instanceof Map<?, ?> single) return List.of((Map<String, Object>) single);
        if (!(value instanceof List<?> list) || list.stream().anyMatch(e -> !(e instanceof Map<?, ?>))) {
            throw new IllegalArgumentException("'" + field + "' is a list of {\"path\": [...], ...} entries");
        }
        return (List<Map<String, Object>>) value;
    }

    /** ["marks", "<item>"] or "updated_at": 1 to 8 attribute names, none empty. */
    private static List<String> path(Object value) {
        List<String> path = value instanceof List<?> list ? list.stream().map(e -> e == null ? "" : String.valueOf(e)).toList()
                : value == null ? List.of() : List.of(String.valueOf(value));
        if (path.isEmpty() || path.size() > 8 || path.stream().anyMatch(String::isBlank)) {
            throw new IllegalArgumentException("Every 'path' is 1 to 8 non-empty attribute names");
        }
        return path;
    }
}
