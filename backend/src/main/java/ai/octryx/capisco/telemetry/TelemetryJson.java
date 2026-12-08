package ai.octryx.capisco.telemetry;

import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.LinkedHashMap;
import java.util.Map;

/** Attribute maps as a source returns them: a map already, or JSON text; values become text, broken JSON nothing. */
final class TelemetryJson {

    private static final ObjectMapper JSON = new ObjectMapper();

    private TelemetryJson() {
    }

    @SuppressWarnings("unchecked")
    static Map<String, String> map(Object value) {
        Map<?, ?> raw;
        if (value instanceof Map<?, ?> m) {
            raw = m;
        } else if (value == null || String.valueOf(value).isBlank()) {
            return Map.of();
        } else {
            try {
                raw = JSON.readValue(String.valueOf(value), Map.class);
            } catch (Exception broken) {
                return Map.of();
            }
        }
        Map<String, String> out = new LinkedHashMap<>();
        raw.forEach((k, v) -> {
            if (k != null && v != null) out.put(String.valueOf(k), String.valueOf(v));
        });
        return out;
    }
}
