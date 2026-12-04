package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import org.springframework.security.access.AccessDeniedException;
import java.time.Instant;
import java.util.*;

/**
 * Record values, selected-table queries and typed reference parameters for the assistant's data
 * tools.
 */
final class AssistantRecords {
    private AssistantRecords() {}

    static Object recordValue(Object value, int depth) {
        if (depth > 6) throw new IllegalArgumentException("assistant.recordPayloadLimit");
        try {
            if (value == null || value instanceof Number || value instanceof Boolean) return value;
            if (value instanceof java.sql.Array array)
                return recordValue(array.getArray(), depth + 1);
            if (value instanceof byte[] bytes) {
                if (bytes.length > 131072)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                return java.util.Base64.getEncoder().encodeToString(bytes);
            }
            if (value.getClass().isArray()) {
                int length = java.lang.reflect.Array.getLength(value);
                if (length > 4096)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                var out = new ArrayList<Object>();
                for (int n = 0; n < length; n++)
                    out.add(recordValue(java.lang.reflect.Array.get(value, n), depth + 1));
                return out;
            }
            if (value instanceof Collection<?> values) {
                if (values.size() > 4096)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                var out = new ArrayList<Object>();
                for (var item : values) out.add(recordValue(item, depth + 1));
                return out;
            }
            if (value instanceof Map<?, ?> values) {
                if (values.size() > 256)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                var out = new LinkedHashMap<String, Object>();
                for (var entry : values.entrySet())
                    out.put(
                            String.valueOf(entry.getKey()),
                            recordValue(entry.getValue(), depth + 1));
                return out;
            }
            if (value instanceof java.sql.Clob clob) {
                if (clob.length() > 131072)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                return clob.getSubString(1, (int) clob.length());
            }
            if (value instanceof java.sql.Blob blob) {
                if (blob.length() > 131072)
                    throw new IllegalArgumentException("assistant.recordPayloadLimit");
                return java.util.Base64.getEncoder()
                        .encodeToString(blob.getBytes(1, (int) blob.length()));
            }
            return value.toString();
        } catch (java.sql.SQLException invalid) {
            throw new IllegalArgumentException("assistant.recordPayloadLimit");
        }
    }

    private static JsonNode component(JsonNode node, String id) {
        if (node.isObject()) {
            if (id.equals(node.path("id").asText()) && "aggrid".equals(node.path("type").asText()))
                return node;
            for (String key : List.of("containers", "components")) {
                var found = component(node.path(key), id);
                if (found != null) return found;
            }
        } else if (node.isArray())
            for (var child : node) {
                var found = component(child, id);
                if (found != null) return found;
            }
        return null;
    }

    static String selectedTableQuery(
            JsonNode layout,
            AssistantTools.Selection selection,
            long datasetId,
            String datasetName) {
        if (selection.componentId() == null
                || selection.componentId().isBlank()
                || selection.componentId().length() > 200)
            throw new IllegalArgumentException("assistant.selectionBindingRequired");
        var table = component(layout, selection.componentId());
        if (table == null) throw new AccessDeniedException("assistant.datasetBlocked");
        var properties = table.path("properties");
        var binding = table.path("dataset");
        if (binding.isMissingNode() || binding.isNull() || binding.asText().isBlank())
            binding = properties.path("dataset");
        String sql = properties.path("query").asText();
        String queryName = properties.path("queryName").asText();
        if (!queryName.isBlank()) {
            JsonNode query = null;
            for (var q : layout.path("queries"))
                if (queryName.equals(q.path("name").asText())) {
                    query = q;
                    break;
                }
            if (query == null
                    || query.hasNonNull("derive")
                    || !Set.of("", "sql").contains(query.path("kind").asText()))
                throw new AccessDeniedException("assistant.datasetBlocked");
            binding = query.path("datasetId");
            sql = query.path("sql").asText();
        }
        if (!binding.asText().equals(datasetName)
                && !binding.asText().equals(String.valueOf(datasetId)))
            throw new AccessDeniedException("assistant.datasetBlocked");
        if (sql.isBlank() || sql.length() > 65536)
            throw new IllegalArgumentException("assistant.datasetBlocked");
        return sql;
    }

    record ReferenceParameter(String expression, Object value) {}

    static ReferenceParameter referenceParameter(Object value, String type) {
        try {
            return switch (type) {
                case "UUID" ->
                        new ReferenceParameter(
                                "CAST(? AS UUID)",
                                java.util.UUID.fromString(value.toString()).toString());
                case "DATE" ->
                        new ReferenceParameter(
                                "CAST(? AS DATE)",
                                java.time.LocalDate.parse(value.toString()).toString());
                case "TIMESTAMP" ->
                        new ReferenceParameter("CAST(? AS TIMESTAMP)", timestampReference(value));
                case "TIMESTAMP_WITH_TIME_ZONE" ->
                        new ReferenceParameter(
                                "CAST(? AS TIMESTAMP WITH TIME ZONE)",
                                java.time.OffsetDateTime.parse(value.toString().replace(' ', 'T'))
                                        .toString());
                case "LONG" ->
                        new ReferenceParameter(
                                "?", new java.math.BigDecimal(value.toString()).longValueExact());
                case "STRING" -> new ReferenceParameter("?", value.toString());
                case "AUTO" -> new ReferenceParameter("?", value);
                default -> throw new IllegalArgumentException("assistant.invalidReference");
            };
        } catch (Exception invalid) {
            throw new IllegalArgumentException("assistant.invalidReference");
        }
    }

    private static String timestampReference(Object value) {
        // Numeric/offset wire forms come from java.sql.Timestamp JSON serialization.
        if (value instanceof Number number)
            return java.time.Instant.ofEpochMilli(
                            new java.math.BigDecimal(number.toString()).longValueExact())
                    .atZone(java.time.ZoneId.systemDefault())
                    .toLocalDateTime()
                    .toString();
        String text = value.toString().replace(' ', 'T');
        try {
            return java.time.LocalDateTime.parse(text).toString();
        } catch (java.time.format.DateTimeParseException offset) {
            return java.time.OffsetDateTime.parse(text)
                    .atZoneSameInstant(java.time.ZoneId.systemDefault())
                    .toLocalDateTime()
                    .toString();
        }
    }
}
