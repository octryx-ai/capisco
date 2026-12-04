package ai.octryx.capisco.datamanagement.modelling;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** JSON form of plan steps, statements and before-objects as the plan store keeps them. */
final class PlanJson {

    private final ObjectMapper mapper = new ObjectMapper();

    /** The before-state of the objects a plan touches, for the way back. */
    String writeObjects(java.util.Collection<SchemaObject> objects) {
        try {
            return mapper.writeValueAsString(objects == null ? List.of() : objects);
        } catch (Exception e) {
            // Never a reason to refuse a plan; the reverse view then has nothing to describe from.
            return "[]";
        }
    }

    String write(List<ChangeStep> steps) {
        try {
            return mapper.writeValueAsString(steps);
        } catch (Exception e) {
            throw new IllegalStateException("The plan could not be stored: " + e.getMessage(), e);
        }
    }

    List<ChangeStep> read(String json) {
        try {
            return List.of(mapper.readValue(json, ChangeStep[].class));
        } catch (Exception e) {
            throw new IllegalStateException("The stored plan cannot be read: " + e.getMessage(), e);
        }
    }

    String writeStrings(List<String> values) {
        try {
            return mapper.writeValueAsString(values);
        } catch (Exception e) {
            return "[]";
        }
    }

    @SuppressWarnings("unchecked")
    List<String> readStrings(String json) {
        try {
            return List.of(mapper.readValue(json, String[].class));
        } catch (Exception e) {
            return List.of();
        }
    }

    /** Parses stored before-objects keyed for comparison, keeping what was read before an error. */
    Map<String, SchemaObject> readObjects(String text) {
        Map<String, SchemaObject> out = new LinkedHashMap<>();
        try {
            for (SchemaObject object : mapper.readValue(text, SchemaObject[].class)) {
                out.put(object.key(), object);
            }
        } catch (Exception e) {
            return out;
        }
        return out;
    }
}
