package ai.octryx.capisco.tenant.property;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.ArrayList;
import java.util.List;
import java.util.regex.Pattern;

/** What a stored tenant property value means. */
public final class TenantPropertyValueCodec {

    public static final String ONE = "one";
    public static final String MANY = "many";

    /** A stable key: lower case, starting with a letter, underscores allowed. */
    public static final Pattern KEY = Pattern.compile("[a-z][a-z0-9_]{0,63}");

    private static final ObjectMapper JSON = new ObjectMapper();

    private TenantPropertyValueCodec() {
    }

    public enum State { EMPTY, SET }

    /** One stored value, read. */
    public record Value(State state, String single, List<String> several) {
    }

    public static boolean isCardinality(String cardinality) {
        return ONE.equals(cardinality) || MANY.equals(cardinality);
    }

    /**
     * Reads a stored value. The caller has already established that a row exists; a missing row is
     * "unset" and never reaches this method.
     */
    public static Value read(String stored, String cardinality) {
        String text = stored == null ? "" : stored;
        if (MANY.equals(cardinality)) {
            List<String> values = parseList(text);
            return values.isEmpty()
                    ? new Value(State.EMPTY, null, List.of())
                    : new Value(State.SET, null, List.copyOf(values));
        }
        return text.isEmpty()
                ? new Value(State.EMPTY, null, null)
                : new Value(State.SET, text, null);
    }

    /**
     * The form a value is stored in - validated, and blank lists normalised.
     *
     * @throws IllegalArgumentException when the value does not fit the cardinality
     */
    public static String normalise(String value, String cardinality) {
        String text = value == null ? "" : value;
        if (MANY.equals(cardinality)) {
            try {
                return JSON.writeValueAsString(parseList(text));
            } catch (JsonProcessingException impossible) {
                throw new IllegalStateException("A list of strings could not be written", impossible);
            }
        }
        return text;
    }

    /** A list value as stored text. */
    public static String writeList(List<String> values) {
        return normalise(toJson(values), MANY);
    }

    private static String toJson(List<String> values) {
        try {
            return JSON.writeValueAsString(values);
        } catch (JsonProcessingException impossible) {
            throw new IllegalStateException("A list of strings could not be written", impossible);
        }
    }

    private static List<String> parseList(String text) {
        if (text.isBlank()) {
            return List.of();
        }
        JsonNode node;
        try {
            node = JSON.readTree(text);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException(
                    "A list-valued property must hold a JSON array of strings", e);
        }
        if (node == null || !node.isArray()) {
            throw new IllegalArgumentException(
                    "A list-valued property must hold a JSON array of strings");
        }
        List<String> out = new ArrayList<>();
        for (JsonNode element : node) {
            if (!element.isTextual() || element.asText().isBlank()) {
                // A blank member means nothing and would only be found by the
                // consumer that tried to match against it.
                throw new IllegalArgumentException(
                        "Every member of a list-valued property must be non-blank text");
            }
            out.add(element.asText());
        }
        return out;
    }
}
