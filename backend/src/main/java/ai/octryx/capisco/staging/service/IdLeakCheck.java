package ai.octryx.capisco.staging.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.util.*;
import java.util.regex.Pattern;

/** No export may name another object by an id this database assigned. Every environment numbers its rows itself. */
public final class IdLeakCheck {

    private static final Pattern ID_KEY = Pattern.compile(".*(Id|_id|Ids|_ids|ID)$");
    private static final Set<String> REFERENCE_KEYS = Set.of("dataset", "navigateTo"); // navigateTo: a button's page id
    /** Business numbers, not row ids. Extend only with a reason. */
    static final Set<String> ALLOWED = Set.of(
            "id");                     // a component's own id inside a layout (a string, never a row)
    /**
     * Business values that are only allowed in some folders, because the same key elsewhere can be a row id. {@code
     * tenant_id} in a page layout is a page or query parameter of the analytics data - the tenant's business key
     * ({@code externalKey}, e.g. 7 = a demo tenant), the same in every environment - while a {@code tenant_id} column
     * of a row (a calendar's) is this database's tenant row and stays a leak.
     */
    static final Map<String, Set<String>> ALLOWED_IN = Map.of(
            "pages/layout/", Set.of("tenant_id"));
    /**
     * A tenant's property values (and its aliases'), keyed by property key. The keys are named by an administrator
     * and the values are business values entered per tenant - a property {@code partner_id} holding the number
     * another system gives the tenant is exactly what a tenant key property is for, and the same in every
     * environment.
     */
    private static final String TENANT_FOLDER = "tenants/";
    private static final String PROPERTY_VALUES = "properties";
    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final int MAX_DEPTH = 60;

    public record Leak(String path, String key, String value) {
        @Override
        public String toString() {
            return path + ": " + key + "=" + value;
        }
    }

    private IdLeakCheck() { }

    public static List<Leak> find(Map<String, String> files) {
        List<Leak> out = new ArrayList<>();
        for (var e : files.entrySet()) {
            if (e.getKey().equals("manifest.json") || !e.getKey().endsWith(".json")) continue;
            try {
                walk(MAPPER.readTree(e.getValue()), e.getKey(), null, out, 0);
            } catch (Exception ignored) {
                // not JSON: nothing this check can read
            }
        }
        return out;
    }

    private static boolean allowed(String key, String path) {
        if (ALLOWED.contains(key)) return true;
        for (var e : ALLOWED_IN.entrySet()) {
            if (path.startsWith(e.getKey()) && e.getValue().contains(key)) return true;
        }
        return false;
    }

    private static void walk(JsonNode node, String path, String field, List<Leak> out, int depth) {
        if (node == null || depth > MAX_DEPTH) return;
        if (node.isObject()) {
            boolean propertyValues = PROPERTY_VALUES.equals(field) && path.startsWith(TENANT_FOLDER);
            node.properties().forEach(f -> {
                String key = f.getKey();
                JsonNode v = f.getValue();
                if (!propertyValues && !allowed(key, path) && (ID_KEY.matcher(key).matches() || REFERENCE_KEYS.contains(key))) {
                    if (v.isArray()) v.forEach(x -> check(x, key, path, out));
                    else check(v, key, path, out);
                }
                walk(v, path, key, out, depth + 1);
            });
        } else if (node.isArray()) {
            node.forEach(x -> walk(x, path, field, out, depth + 1));
        } else if (node.isTextual()) {
            String t = node.asText().strip();
            if ((t.startsWith("{") || t.startsWith("[")) && t.length() > 1) {
                try {
                    walk(MAPPER.readTree(t), path, field, out, depth + 1);
                    return;
                } catch (Exception ignored) {
                    // plain text that starts with a bracket - checked below
                }
            }
            // A JSON string is walked above, so a route inside it is reported once, under its own key, and not again
            // as part of the whole text.
            if (LayoutReferences.hasAppbuilderPageId(t)) {
                out.add(new Leak(path, field == null ? "(route)" : field, t.length() > 160 ? t.substring(0, 160) + "..." : t));
            }
        }
    }

    private static void check(JsonNode v, String key, String path, List<Leak> out) {
        if (v.isIntegralNumber() || (v.isTextual() && v.asText().strip().matches("\\d+"))) {
            out.add(new Leak(path, key, v.asText()));
        }
    }
}
