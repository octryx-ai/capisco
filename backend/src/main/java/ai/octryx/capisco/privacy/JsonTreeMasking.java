package ai.octryx.capisco.privacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.fasterxml.jackson.databind.node.TextNode;

import java.util.ArrayList;
import java.util.Iterator;
import java.util.List;
import java.util.Map;

/** Masks a JSON tree by key name, reading JSON held in text fields too; records what it hands out. */
final class JsonTreeMasking {

    private static final ObjectMapper MAPPER = new ObjectMapper().findAndRegisterModules();

    private final PiiMasker masker;
    private final Map<String, MaskType> names;
    private final Map<String, String> handedOut;

    JsonTreeMasking(PiiMasker masker, Map<String, MaskType> names, Map<String, String> handedOut) {
        this.masker = masker;
        this.names = names;
        this.handedOut = handedOut;
    }

    JsonNode walk(JsonNode node, int depth) {
        if (depth > 40 || node == null) {
            return node;
        }
        if (node.isObject()) {
            ObjectNode obj = (ObjectNode) node;
            Iterator<Map.Entry<String, JsonNode>> it = obj.fields();
            List<Map.Entry<String, JsonNode>> fields = new ArrayList<>();
            it.forEachRemaining(fields::add);
            for (Map.Entry<String, JsonNode> f : fields) {
                MaskType t = names.get(SqlLineage.normal(f.getKey()));
                JsonNode v = f.getValue();
                if (t != null && v != null && !v.isNull()) {
                    String raw = v.isValueNode() ? v.asText() : v.toString();
                    Object masked = masker.mask(t, raw);
                    obj.set(f.getKey(), TextNode.valueOf(String.valueOf(masked)));
                    PersonalDataMasking.remember(handedOut, masked, raw);
                } else {
                    obj.set(f.getKey(), walk(v, depth + 1));
                }
            }
            return obj;
        }
        if (node.isArray()) {
            ArrayNode arr = (ArrayNode) node;
            for (int i = 0; i < arr.size(); i++) {
                arr.set(i, walk(arr.get(i), depth + 1));
            }
            return arr;
        }
        if (node.isTextual()) {
            String s = node.asText().trim();
            if (s.length() > 1 && ((s.startsWith("{") && s.endsWith("}")) || (s.startsWith("[") && s.endsWith("]")))) {
                try {
                    JsonNode inner = MAPPER.readTree(s);
                    JsonNode masked = walk(inner, depth + 1);
                    return TextNode.valueOf(MAPPER.writeValueAsString(masked));
                } catch (Exception e) {
                    return node;
                }
            }
        }
        return node;
    }
}
