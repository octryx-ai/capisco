package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;

import java.util.Map;

/**
 * One MCP tool, a Spring bean running as the signed-in administrator with every existing access check.
 * Tools that change something say so (readOnly=false), so the client asks the user first.
 */
public interface McpTool {
    String name();

    /** Short human title. */
    String title();

    /** What the tool does and when to use it - written for the model that picks tools. */
    String description();

    /** JSON Schema of the arguments (type object). */
    Map<String, Object> inputSchema();

    default boolean readOnly() {
        return true;
    }

    /** Deletes or overwrites something that cannot simply be undone. */
    default boolean destructive() {
        return false;
    }

    /** The result as plain data (maps, lists, strings, numbers); thrown exceptions become tool errors. */
    Object call(JsonNode arguments);
}
