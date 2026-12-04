package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;

final class AssistantJson {
    static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();
    static String write(Object value) {
        try { return MAPPER.writeValueAsString(value); }
        catch (Exception e) { throw new IllegalArgumentException("assistant.invalidJson"); }
    }
    static JsonNode read(String text) {
        try { return MAPPER.readTree(text); }
        catch (Exception e) { throw new IllegalArgumentException("assistant.invalidJson"); }
    }
    static ArrayNode array(String text) { return (ArrayNode) read(text); }
    static Object plain(JsonNode node) { return MAPPER.convertValue(node,Object.class); }
    static String bounded(String text, int max) {
        if (text == null || text.isBlank() || text.length() > max) throw new IllegalArgumentException("assistant.inputLimit");
        return text;
    }
}
