package ai.octryx.capisco.appbuilder.query;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.EntityNotFoundException;

import java.util.ArrayDeque;
import java.util.Deque;

/** Finds registered statements in a published layout and wraps Cypher statements for Apache AGE. */
final class RegisteredStatements {

    private static final ObjectMapper JSON = new ObjectMapper();

    private RegisteredStatements() {
    }

    /**
     * A statement of the published layout and where it runs: a dataset, or an external data source (its key).
     * graph / columns: a Cypher page query - the server builds the Apache AGE call around it.
     */
    record Statement(String sql, Long datasetId, String dataSourceKey, String graph, String columns) {
        Statement(String sql, Long datasetId) {
            this(sql, datasetId, null, null, null);
        }
    }

    /**
     * The statement of the published layout that reads, word for word, like {@code template} and runs on
     * {@code datasetId}: a page query ({@code sql} + {@code datasetId}) or a property of a component whose dataset is
     * that one. Nothing else is ever run - a statement the builder did not publish does not exist here.
     */
    static Statement statement(JsonNode layout, String template, Long datasetId) {
        return statement(layout, template, datasetId, null);
    }

    /** With dataSourceKey: a component statement on that external source instead of a dataset. */
    static Statement statement(JsonNode layout, String template, Long datasetId, String dataSourceKey) {
        boolean external = dataSourceKey != null && !dataSourceKey.isBlank();
        if (template == null || template.isBlank() || (datasetId == null) == !external) {
            throw new IllegalArgumentException("Name the statement and its dataset or data source.");
        }
        String wanted = normal(template);
        for (JsonNode q : external ? JSON.createArrayNode() : layout.path("queries")) {
            String kind = q.path("kind").asText("sql");
            if ((kind.equals("sql") || kind.equals("cypher")) && q.path("sql").isTextual() && wanted.equals(normal(q.path("sql").asText()))
                    && datasetId.equals(datasetId(q.path("datasetId")))) {
                return kind.equals("cypher")
                        ? new Statement(q.path("sql").asText(), datasetId, null, q.path("graphName").asText(""), q.path("returnColumns").asText(""))
                        : new Statement(q.path("sql").asText(), datasetId);
            }
        }
        Deque<JsonNode> todo = new ArrayDeque<>();
        todo.push(layout.path("containers"));
        while (!todo.isEmpty()) {
            JsonNode n = todo.pop();
            if (n.isObject() && n.has("type") && n.path("properties").isObject()) {
                JsonNode props = n.path("properties");
                if (external) {
                    String source = props.hasNonNull("dataSource") ? props.path("dataSource").asText() : n.path("dataSource").asText("");
                    String held = dataSourceKey.equals(source) ? held(props, wanted, 0) : null;
                    if (held != null) {
                        return new Statement(held, null, dataSourceKey, null, null);
                    }
                    if (n.isContainerNode()) {
                        n.forEach(todo::push);
                    }
                    continue;
                }
                Long own = datasetId(props.hasNonNull("dataset") ? props.path("dataset") : n.path("dataset"));
                String held = own != null && own.equals(datasetId) ? held(props, wanted, 0) : null;
                if (held != null) {
                    return new Statement(held, datasetId);
                }
            }
            if (n.isContainerNode()) {
                n.forEach(todo::push);
            }
        }
        throw new EntityNotFoundException("This statement is not registered in the published page.");
    }

    /**
     * The property of the component that reads like the template (see normal), also inside properties that hold
     * JSON text; null when there is none. What runs is the layout's own text, never the browser's.
     */
    private static String held(JsonNode node, String wanted, int depth) {
        if (depth > 4) {
            return null;
        }
        if (node.isTextual()) {
            String text = node.asText();
            if (normal(text).equals(wanted)) {
                return text;
            }
            String t = text.trim();
            if ((t.startsWith("{") || t.startsWith("[")) && t.length() > wanted.length()) {
                try {
                    return held(JSON.readTree(t), wanted, depth + 1);
                } catch (Exception e) {
                    return null;
                }
            }
            return null;
        }
        for (JsonNode child : node) {
            String found = held(child, wanted, depth + 1);
            if (found != null) {
                return found;
            }
        }
        return null;
    }

    /**
     * The Apache AGE call around a filled Cypher statement (pageQuerySlice.buildStatement, now on the server):
     * graph name and column list from the layout, checked; the body sits in a $$ block it must not close.
     */
    static String cypher(String body, String graph, String columns) {
        if (graph == null || !graph.matches("[A-Za-z_][A-Za-z0-9_]*")) {
            throw new IllegalArgumentException("Invalid graph name for a Cypher query.");
        }
        String text = body.strip().replaceAll(";\\s*$", "");
        if (text.contains("$$")) {
            throw new IllegalArgumentException("A Cypher query must not contain the sequence $$.");
        }
        String cols = columns == null || columns.isBlank() ? "v agtype" : columns.trim();
        if (!cols.matches("[A-Za-z0-9_ ,]+")) {
            throw new IllegalArgumentException("Invalid column list for a Cypher query.");
        }
        return "SELECT * FROM cypher('" + graph + "', $$ " + text + " $$) AS (" + cols + ")";
    }

    /** Leading/trailing blanks and a closing ";" do not make another statement - some tiles trim before sending. */
    static String normal(String sql) {
        return sql.strip().replaceAll("[;\\s]+$", "");
    }

    /** The dataset id of a layout value ("45" or 45); null when there is none. */
    private static Long datasetId(JsonNode node) {
        String text = node == null ? "" : node.asText("").trim();
        return text.matches("\\d{1,18}") ? Long.valueOf(text) : null;
    }

    /**
     * The page's declared parameter types, page setting {@code paramTypes} as JSON text or object, e.g.
     * {@code {"customer_id": "text"}}; unknown types are ignored.
     */
    static java.util.Map<String, SqlTemplateFiller.ParamType> paramTypes(JsonNode layout) {
        var out = new java.util.HashMap<String, SqlTemplateFiller.ParamType>();
        JsonNode declared = layout.path("settings").path("paramTypes");
        if (declared.isTextual()) {
            try {
                declared = JSON.readTree(declared.asText());
            } catch (Exception unreadable) {
                return out;
            }
        }
        declared.fields().forEachRemaining(e -> {
            String type = e.getValue().asText("").trim().toUpperCase(java.util.Locale.ROOT);
            if (type.equals("TEXT") || type.equals("NUMBER")) out.put(e.getKey(), SqlTemplateFiller.ParamType.valueOf(type));
        });
        return out;
    }
}
