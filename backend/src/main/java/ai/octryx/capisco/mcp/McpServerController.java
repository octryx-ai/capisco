package ai.octryx.capisco.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.mcp.tool.McpTool;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.function.Function;
import java.util.stream.Collectors;

/**
 * The MCP endpoint (Streamable HTTP, JSON, stateless): initialize, ping, tools/list, tools/call.
 * Reached only on the MCP port with an administrator's MCP token (McpGate); every tool call is audited.
 */
// McpGate already admits only an administrator's MCP token; the role check here keeps that true on its own.
@PreAuthorize("hasRole('ADMIN')")
@RestController
public class McpServerController {

    private static final Logger log = LoggerFactory.getLogger(McpServerController.class);
    static final List<String> PROTOCOLS = List.of("2025-06-18", "2025-03-26");
    private static final ObjectMapper JSON = new ObjectMapper();

    private final Map<String, McpTool> tools;
    private final AuditTrailService audit;
    private final String version;
    private final String instance;
    /** The application's JSON mapper (dates, SQL arrays) - results are written exactly like the REST API writes them. */
    private final tools.jackson.databind.json.JsonMapper out;

    public McpServerController(List<McpTool> tools, AuditTrailService audit, @Value("${app.release-version:unknown}") String version,
                               McpSettings settings, tools.jackson.databind.json.JsonMapper out) {
        this.tools = tools.stream().collect(Collectors.toMap(McpTool::name, Function.identity(), (a, b) -> a, LinkedHashMap::new));
        this.audit = audit;
        this.version = version;
        this.instance = settings.instanceName();
        this.out = out;
    }

    /**
     * Reads and writes the JSON itself: the MVC converters use another JSON library than the tools, and its
     * serialization of their results (JsonNode trees, DTOs) would not be faithful.
     */
    @PostMapping(value = McpSettings.MCP_PATH, consumes = MediaType.APPLICATION_JSON_VALUE, produces = MediaType.APPLICATION_JSON_VALUE)
    public ResponseEntity<String> handle(@RequestBody String body) {
        JsonNode message;
        try {
            message = JSON.readTree(body);
        } catch (Exception e) {
            return json(400, error(null, -32700, "Parse error"));
        }
        ResponseEntity<?> r = handle(message);
        return r.getBody() == null ? ResponseEntity.status(r.getStatusCode()).build() : json(r.getStatusCode().value(), r.getBody());
    }

    private ResponseEntity<String> json(int status, Object value) {
        try {
            return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON).body(out.writeValueAsString(value));
        } catch (Exception e) {
            return ResponseEntity.status(500).contentType(MediaType.APPLICATION_JSON)
                    .body("{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32603,\"message\":\"Internal error\"}}");
        }
    }

    ResponseEntity<?> handle(JsonNode message) {
        if (message == null || !message.isObject() || !"2.0".equals(message.path("jsonrpc").asText())) {
            return ResponseEntity.badRequest().body(error(null, -32600, "Invalid JSON-RPC 2.0 request"));
        }
        JsonNode rawId = message.get("id");
        String method = message.path("method").asText("");
        if (rawId == null || rawId.isNull()) {
            return ResponseEntity.accepted().build(); // notification (e.g. notifications/initialized): nothing to answer
        }
        // Plain value, not a JsonNode: the response is written by whichever JSON library the converters use.
        Object id = rawId.isIntegralNumber() ? (Object) rawId.longValue() : rawId.isNumber() ? rawId.doubleValue() : rawId.asText();
        JsonNode params = message.path("params");
        return switch (method) {
            case "initialize" -> ResponseEntity.ok(result(id, initialize(params)));
            case "ping" -> ResponseEntity.ok(result(id, Map.of()));
            case "tools/list" -> ResponseEntity.ok(result(id, Map.of("tools", tools.values().stream().map(McpServerController::describe).toList())));
            case "tools/call" -> ResponseEntity.ok(call(id, params));
            default -> ResponseEntity.ok(error(id, -32601, "Method not found: " + method));
        };
    }

    private Map<String, Object> initialize(JsonNode params) {
        String asked = params.path("protocolVersion").asText("");
        return Map.of("protocolVersion", PROTOCOLS.contains(asked) ? asked : PROTOCOLS.get(0),
                "capabilities", Map.of("tools", Map.of("listChanged", false)),
                "serverInfo", Map.of("name", "capisco", "title", "Capisco App Builder (" + instance + ")", "version", version),
                "instructions", "Capisco App Builder for administrators on the installation \"" + instance + "\". Call capisco_info "
                        + "first. Several Capisco installations may be connected: always name this one when you report or ask for "
                        + "confirmation. Read and test before you change; drafts stay drafts until published; publishing and "
                        + "deleting need the user's confirmation.");
    }

    static Map<String, Object> describe(McpTool t) {
        return Map.of("name", t.name(), "title", t.title(), "description", t.description(), "inputSchema", t.inputSchema(),
                "annotations", Map.of("title", t.title(), "readOnlyHint", t.readOnly(), "destructiveHint", t.destructive(),
                        "openWorldHint", false));
    }

    private Map<String, Object> call(Object id, JsonNode params) {
        String name = params.path("name").asText("");
        McpTool tool = tools.get(name);
        if (tool == null) return error(id, -32602, "Unknown tool: " + name);
        JsonNode arguments = params.has("arguments") && params.get("arguments").isObject() ? params.get("arguments") : JSON.createObjectNode();
        String user = SecurityContextHolder.getContext().getAuthentication().getName();
        try {
            Object result = tool.call(arguments);
            audit.record("MCP_TOOL", "MCP", name, "MCP tool " + name + " by " + user + (tool.readOnly() ? "" : " (changing)"));
            Map<String, Object> wrapped = new LinkedHashMap<>();
            String text = result instanceof String s ? s : out.writerWithDefaultPrettyPrinter().writeValueAsString(result);
            wrapped.put("content", List.of(Map.of("type", "text", "text", text)));
            if (result instanceof Map<?, ?>) wrapped.put("structuredContent", result);
            wrapped.put("isError", false);
            return result(id, wrapped);
        } catch (AccessDeniedException | IllegalArgumentException | IllegalStateException | jakarta.persistence.EntityNotFoundException e) {
            // Expected refusals are tool results the model can act on, not protocol errors.
            audit.record("MCP_TOOL", "MCP", name, "MCP tool " + name + " by " + user + " refused: " + e.getMessage());
            return result(id, Map.of("content", List.of(Map.of("type", "text", "text", e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage())),
                    "isError", true));
        } catch (Exception e) {
            log.warn("MCP tool {} failed", name, e);
            return result(id, Map.of("content", List.of(Map.of("type", "text", "text", "The tool failed: " + e.getClass().getSimpleName())),
                    "isError", true));
        }
    }

    private static Map<String, Object> result(Object id, Object result) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jsonrpc", "2.0");
        m.put("id", id);
        m.put("result", result);
        return m;
    }

    private static Map<String, Object> error(Object id, int code, String message) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("jsonrpc", "2.0");
        m.put("id", id);
        m.put("error", Map.of("code", code, "message", message));
        return m;
    }
}
