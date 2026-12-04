package ai.octryx.capisco.datamanagement.datasource.service;

import java.util.Map;

/** Reading fields from a key-value request map. */
final class KeyValueRequests {

    private KeyValueRequests() {
    }

    static String str(Object o, String fallback) {
        return o != null && !String.valueOf(o).isBlank() ? String.valueOf(o) : fallback;
    }

    static String requiredStr(Map<String, Object> request, String field) {
        Object v = request.get(field);
        if (v == null || String.valueOf(v).isBlank()) {
            throw new IllegalArgumentException("Field '" + field + "' is mandatory");
        }
        return String.valueOf(v);
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> requiredMap(Map<String, Object> request, String field) {
        Object v = request.get(field);
        if (!(v instanceof Map<?, ?> m) || m.isEmpty()) {
            throw new IllegalArgumentException("Field '" + field + "' (object) is mandatory");
        }
        return (Map<String, Object>) m;
    }

    static int asInt(Object o, int fallback) {
        if (o == null) return fallback;
        if (o instanceof Number n) return n.intValue();
        try {
            return Integer.parseInt(String.valueOf(o).trim());
        } catch (NumberFormatException e) {
            return fallback;
        }
    }
}
