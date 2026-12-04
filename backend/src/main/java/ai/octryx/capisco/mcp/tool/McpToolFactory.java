package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.http.ResponseEntity;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;

/**
 * Small building blocks for the MCP tools: argument schemas, argument reading, and turning a controller's answer into
 * a tool result. The tools call the existing controllers (as Spring beans), so the platform's own checks - roles,
 * page permissions, tenant filter, version guard, structure check - apply exactly as in the browser.
 */
final class McpToolFactory {
    /** For tool arguments and layouts (with java.time support, like the application's mapper). */
    static final ObjectMapper JSON = new ObjectMapper().findAndRegisterModules();

    /** A JsonNode tree as plain maps/lists, so results never carry another library's node types. */
    static Object plain(JsonNode node) {
        return JSON.convertValue(node, Object.class);
    }

    private McpToolFactory() { }

    /** A tool defined by its parts (most tools need nothing more). */
    record Simple(String name, String title, String description, Map<String, Object> inputSchema, boolean readOnly,
                  boolean destructive, Function<JsonNode, Object> handler) implements McpTool {
        public Object call(JsonNode arguments) { return handler.apply(arguments); }
    }

    static McpTool read(String name, String title, String description, Map<String, Object> schema, Function<JsonNode, Object> h) {
        return new Simple(name, title, description, schema, true, false, h);
    }

    static McpTool change(String name, String title, String description, Map<String, Object> schema, Function<JsonNode, Object> h) {
        return new Simple(name, title, description, schema, false, false, h);
    }

    static McpTool destroy(String name, String title, String description, Map<String, Object> schema, Function<JsonNode, Object> h) {
        return new Simple(name, title, description, schema, false, true, h);
    }

    // ------------------------------------------------------------- schemas

    static Map<String, Object> schema(Map<String, Object> properties, String... required) {
        Map<String, Object> s = new LinkedHashMap<>();
        s.put("type", "object");
        s.put("properties", properties);
        if (required.length > 0) s.put("required", List.of(required));
        s.put("additionalProperties", false);
        return s;
    }

    static Map<String, Object> props(Object... nameAndSchema) {
        Map<String, Object> m = new LinkedHashMap<>();
        for (int i = 0; i < nameAndSchema.length; i += 2) m.put((String) nameAndSchema[i], nameAndSchema[i + 1]);
        return m;
    }

    static Map<String, Object> str(String description) { return Map.of("type", "string", "description", description); }
    static Map<String, Object> num(String description) { return Map.of("type", "integer", "description", description); }
    static Map<String, Object> bool(String description) { return Map.of("type", "boolean", "description", description); }
    static Map<String, Object> obj(String description) { return Map.of("type", "object", "description", description); }
    static Map<String, Object> arr(String description, Map<String, Object> items) {
        return Map.of("type", "array", "description", description, "items", items);
    }
    static Map<String, Object> enumOf(String description, String... values) {
        return Map.of("type", "string", "description", description, "enum", List.of(values));
    }

    static final Map<String, Object> CONFIRMED = bool("true only after the user explicitly confirmed this very action in the "
            + "chat (name the installation and the object when you ask). Without it the tool refuses.");

    // ------------------------------------------------------------- arguments

    static long id(JsonNode a, String field) {
        JsonNode v = a.get(field);
        if (v == null || !v.canConvertToLong()) throw new IllegalArgumentException(field + " is required (a number).");
        return v.asLong();
    }

    static String text(JsonNode a, String field) {
        JsonNode v = a.get(field);
        if (v == null || !v.isTextual() || v.asText().isBlank()) throw new IllegalArgumentException(field + " is required (text).");
        return v.asText();
    }

    static String optText(JsonNode a, String field) {
        JsonNode v = a.get(field);
        return v != null && v.isTextual() && !v.asText().isBlank() ? v.asText() : null;
    }

    static void requireConfirmed(JsonNode a, String what) {
        if (!a.path("userConfirmed").asBoolean(false)) {
            throw new IllegalArgumentException("Not done: " + what + " needs the user's explicit confirmation in the chat first "
                    + "(then call again with userConfirmed=true).");
        }
    }

    // ------------------------------------------------------------- controller answers

    /** The body of a successful answer; a refusal becomes a tool error with the server's own explanation. */
    static Object body(ResponseEntity<?> r) {
        if (r == null) throw new IllegalStateException("No answer.");
        int status = r.getStatusCode().value();
        if (status >= 400) {
            Object b = r.getBody();
            String detail;
            if (b instanceof Map<?, ?> m) {
                // Everything that explains the refusal - e.g. a query's databaseMessage, not only "rejected".
                StringBuilder d = new StringBuilder();
                for (String k : List.of("problems", "message", "error", "databaseMessage", "identifier", "kind", "sqlState")) {
                    Object v = m.get(k);
                    if (v != null && !String.valueOf(v).isBlank()) d.append(d.length() > 0 ? "; " : "").append(k).append(": ").append(v);
                }
                detail = d.length() > 0 ? d.toString() : String.valueOf(m);
            } else {
                detail = b != null ? String.valueOf(b) : "";
            }
            throw new IllegalArgumentException("Refused (" + status + ")" + (detail.isBlank() ? "" : ": " + detail));
        }
        return r.getBody();
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object body) {
        return body instanceof Map<?, ?> m ? (Map<String, Object>) m : JSON.convertValue(body, Map.class);
    }
}
