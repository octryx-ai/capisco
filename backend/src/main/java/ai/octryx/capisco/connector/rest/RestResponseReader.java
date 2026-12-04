package ai.octryx.capisco.connector.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.moduleapi.connector.ColumnType;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.nio.charset.StandardCharsets;
import java.time.Instant;
import java.util.*;

import static ai.octryx.capisco.connector.rest.RestConnector.*;

/** Reads the answer of a {@link RestConnector.RestOperation}: status check, JSON parsing and typed cells. */
final class RestResponseReader {

    static final ObjectMapper JSON = new ObjectMapper()
            .enable(com.fasterxml.jackson.databind.DeserializationFeature.USE_BIG_DECIMAL_FOR_FLOATS);

    private RestResponseReader() {
    }

    static void requireOk(ConnectorResponse r) {
        int s = r.status();
        if (s >= 200 && s < 300) return;
        String code = s >= 300 && s < 400 ? "redirectRefused"
                : s == 401 || s == 403 ? "upstreamDenied"
                : s == 404 ? "notFound"
                : s == 400 || s == 409 || s == 422 ? "rejected"
                : s == 408 || s == 504 ? "timeout"
                : s == 429 || s >= 500 ? "unavailable" : "failed";
        throw new ConnectorException(HttpStatus.BAD_GATEWAY.value(), code, "The target answered " + s);
    }

    static JsonNode parse(ConnectorResponse r) {
        try {
            return JSON.readTree(r.body());
        } catch (Exception e) {
            throw new ConnectorException(HttpStatus.BAD_GATEWAY.value(), "notJson", "The answer is not valid JSON");
        }
    }

    static Object cell(JsonNode v, ColumnType type) {
        if (v == null || v.isMissingNode() || v.isNull()) return null;
        switch (type) {
            case json -> {
                // Structured values must reach evidence/timeline widgets as native
                // lists/maps. Refuse an oversized value instead of cutting its proof.
                if (!v.isContainerNode() || v.toString().getBytes(StandardCharsets.UTF_8).length > MAX_JSON_CELL)
                    throw new ConnectorException(HttpStatus.BAD_GATEWAY.value(), "unexpectedAnswer", "Structured value is invalid or exceeds the column limit");
                return JSON.convertValue(v, Object.class);
            }
            case number -> {
                if (v.isNumber()) return v.numberValue();
                try {
                    return new BigDecimal(v.asText().trim());
                } catch (Exception e) {
                    return null;
                }
            }
            case bool -> {
                if (v.isBoolean()) return v.booleanValue();
                String t = v.asText().trim().toLowerCase(Locale.ROOT);
                return "true".equals(t) ? Boolean.TRUE : "false".equals(t) ? Boolean.FALSE : null;
            }
            case timestamp -> {
                if (v.isNumber() || v.asText().matches("[0-9]{10,13}")) {
                    long n = v.asLong();
                    return Instant.ofEpochMilli(n < 100_000_000_000L ? n * 1000 : n).toString();
                }
                return v.asText();
            }
            default -> {
                String t = v.isValueNode() ? v.asText() : v.toString();
                return t.length() > MAX_CELL ? t.substring(0, MAX_CELL) : t;
            }
        }
    }
}
