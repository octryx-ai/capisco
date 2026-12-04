package ai.octryx.capisco.mcp;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.mcp.tool.McpTool;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.util.ArrayList;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** The JSON-RPC side of the MCP endpoint: handshake, tool list, tool calls and refusals as tool errors. */
class McpServerControllerTest {

    static final ObjectMapper JSON = new ObjectMapper();
    final List<String> audited = new ArrayList<>();

    final McpTool echo = new McpTool() {
        public String name() { return "echo"; }
        public String title() { return "Echo"; }
        public String description() { return "Returns its argument"; }
        public Map<String, Object> inputSchema() { return Map.of("type", "object"); }
        public Object call(JsonNode a) {
            if (a.has("deny")) throw new org.springframework.security.access.AccessDeniedException("no access to that page");
            // A date like the DTOs carry (list_datasets failed on these before the application's mapper wrote the answer).
            return Map.of("said", a.path("text").asText(), "at", java.time.LocalDateTime.of(2026, 10, 28, 9, 30));
        }
    };

    final McpServerController controller = new McpServerController(List.of(echo),
            new AuditTrailService(null, null) {
                @Override public void record(String action, String type, String id, String details) { audited.add(details); }
            }, "0.1.0-TEST", new McpSettings(true, 8083, "https://mcp.example", "https://capisco.example", 3600, 30, "demo-test"),
            tools.jackson.databind.json.JsonMapper.builder().build());

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken("anna", null,
                List.of(new SimpleGrantedAuthority("ROLE_ADMIN"))));
    }

    @AfterEach
    void clear() { SecurityContextHolder.clearContext(); }

    @SuppressWarnings("unchecked")
    Map<String, Object> rpc(String json) throws Exception {
        return JSON.readValue(controller.handle(json).getBody(), Map.class);
    }

    @Test
    @DisplayName("initialize answers the client's protocol version and names the server")
    void initialize() throws Exception {
        var r = rpc("{\"jsonrpc\":\"2.0\",\"id\":1,\"method\":\"initialize\",\"params\":{\"protocolVersion\":\"2025-03-26\"}}");
        @SuppressWarnings("unchecked") var result = (Map<String, Object>) r.get("result");
        assertEquals("2025-03-26", result.get("protocolVersion"));
        assertTrue(String.valueOf(result.get("instructions")).contains("\"demo-test\""), "the instance is named");
        assertEquals(1, ((Number) r.get("id")).intValue());
        assertEquals(202, controller.handle("{\"jsonrpc\":\"2.0\",\"method\":\"notifications/initialized\"}").getStatusCode().value());
    }

    @Test
    @DisplayName("Through Spring MVC's own message converters (the path a real client takes) the endpoint answers")
    void throughSpringMvc() throws Exception {
        var mvc = org.springframework.test.web.servlet.setup.MockMvcBuilders.standaloneSetup(controller).build();
        var result = mvc.perform(org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post("/api/mcp")
                        .contentType("application/json")
                        .content("{\"jsonrpc\":\"2.0\",\"id\":7,\"method\":\"tools/call\",\"params\":{\"name\":\"echo\",\"arguments\":{\"text\":\"tree\"}}}"))
                .andReturn().getResponse();
        assertEquals(200, result.getStatus(), result.getContentAsString());
        assertTrue(result.getContentAsString().contains("\"said\":\"tree\""), result.getContentAsString());
    }

    @Test
    @DisplayName("Tools are listed with schema and hints; calls run as the signed-in user and are audited")
    void listAndCall() throws Exception {
        var list = rpc("{\"jsonrpc\":\"2.0\",\"id\":\"a\",\"method\":\"tools/list\"}");
        assertTrue(JSON.writeValueAsString(list).contains("\"readOnlyHint\":true"));
        var ok = rpc("{\"jsonrpc\":\"2.0\",\"id\":2,\"method\":\"tools/call\",\"params\":{\"name\":\"echo\",\"arguments\":{\"text\":\"hi\"}}}");
        assertTrue(JSON.writeValueAsString(ok).contains("\"said\":\"hi\""));
        assertTrue(JSON.writeValueAsString(ok).contains("2026-10-28T09:30"), "dates are written, not refused");
        assertTrue(audited.get(0).contains("echo by anna"));
        var refused = rpc("{\"jsonrpc\":\"2.0\",\"id\":3,\"method\":\"tools/call\",\"params\":{\"name\":\"echo\",\"arguments\":{\"deny\":true}}}");
        String text = JSON.writeValueAsString(refused);
        assertTrue(text.contains("\"isError\":true") && text.contains("no access to that page"), text);
        var unknown = rpc("{\"jsonrpc\":\"2.0\",\"id\":4,\"method\":\"resources/list\"}");
        assertEquals(-32601, ((Map<?, ?>) unknown.get("error")).get("code"));
    }
}
