package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.moduleapi.ModuleConfiguration;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.util.*;

import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Static helpers of the import: reading file fields, short labels and the column maps per kind. */
final class StagingImportDecoding {

    private StagingImportDecoding() {
    }

    static final ObjectMapper MAPPER = new ObjectMapper();

    static String menuKey(Object type, Object path, Object title, Object application, Object parentTitle) {
        String p = path == null ? "" : String.valueOf(path);
        String t = String.valueOf(type).toLowerCase(java.util.Locale.ROOT);
        String a = application == null ? "" : String.valueOf(application);
        return p.isBlank() ? t + "\u0000title\u0000" + title + "\u0000" + a + "\u0000" + (parentTitle == null ? "" : parentTitle)
                : t + "\u0000path\u0000" + p + "\u0000" + a;
    }

    /** One block of translations: the texts of ONE namespace in ONE language. */
    record TextBlock(String area, String language) {
        String label() {
            return area + " / " + language;
        }
    }

    /** Older exports still carry the origin's version number - shown, never used. */
    static String versionLabel(JsonNode content) {
        String v = text(content, "version");
        return v == null || v.isBlank() ? "" : "v" + v;
    }

    static String textOf(Object o) {
        return o == null ? null : String.valueOf(o);
    }

    static String shortForm(String a, String b, String c) {
        return normal(a) + "|" + normal(b) + "|" + normal(c);
    }

    /** Field in the file -> column in the table, for languages and namespaces. */
    static final Map<String, String> COLUMNS_LANGUAGE = Map.of(
            "languageName", "language_name", "isActive", "is_active", "isDefault", "is_default");

    static final Map<String, String> COLUMNS_AREA = Map.of(
            "displayName", "display_name", "description", "description",
            "isPublic", "is_public", "isActive", "is_active");

    /**
     * The fields of a tenant that are configuration. The key stands here under the name it also carries in the UI:
     * {@code externalKey} is the data id under which the tenant appears in the business data.
     */
    static final Map<String, String> COLUMNS_TENANT = Map.of(
            "externalKey", "external_key");

    static final Map<String, String> COLUMNS_TENANT_PROPERTY = Map.of(
            "name", "name", "displayOrder", "display_order", "required", "required",
            "type", "type", "cardinality", "cardinality");

    static String mapDelta(Map<String, String> local, Map<String, String> remote) {
        Set<String> keys = new TreeSet<>(local.keySet());
        keys.addAll(remote.keySet());
        List<String> out = new ArrayList<>();
        for (String k : keys) {
            if (!Objects.equals(local.get(k), remote.get(k))) out.add(k + " " + shorten(local.get(k)) + " -> " + shorten(remote.get(k)));
        }
        return String.join(", ", out);
    }

    static Map<String, String> stringMap(JsonNode node) {
        Map<String, String> out = new TreeMap<>();
        if (node == null || !node.isObject()) return out;
        node.fields().forEachRemaining(e -> out.put(e.getKey(), e.getValue().isNull() ? null : e.getValue().asText()));
        return out;
    }

    static Map<String, Map<String, String>> aliasesInFile(JsonNode content) {
        Map<String, Map<String, String>> out = new TreeMap<>();
        JsonNode list = content.get("aliases");
        if (list == null || !list.isArray()) return out;
        for (JsonNode a : list) {
            String key = text(a, "aliasKey");
            if (key != null) out.put(key, stringMap(a.get("properties")));
        }
        return out;
    }

    /** "ALL" for a policy on every target of its type, otherwise the reference it names. */
    static String policyTargetRef(JsonNode content) {
        return text(content, "targetName") == null && text(content, "targetUuid") == null ? "ALL" : "ONE";
    }

    /** Field -> column for data source and service connection. */
    static final Map<String, String> COLUMNS_CONNECTION = Map.ofEntries(
            Map.entry("sourceType", "source_type"), Map.entry("driverClass", "driver_class"),
            Map.entry("connectionUrl", "connection_url"), Map.entry("host", "host"),
            Map.entry("port", "port"), Map.entry("database", "database"),
            Map.entry("schema", "schema"), Map.entry("username", "username"),
            Map.entry("useCustomUrl", "use_custom_url"), Map.entry("connectionMode", "connection_mode"),
            Map.entry("baseUrl", "base_url"), Map.entry("externalDatabaseName", "external_database_name"),
            Map.entry("authType", "auth_type"), Map.entry("externalApiCategory", "external_api_category"),
            Map.entry("description", "description"), Map.entry("authMode", "auth_mode"),
            Map.entry("headerName", "header_name"), Map.entry("timeoutMs", "timeout_ms"),
            Map.entry("active", "active"), Map.entry("uuid", "uuid"),
            // The tenant separation of the source: which column carries the tenant and in which key kind (with the
            // tenant property, by key, for the PROPERTY kind). Without these lines they would stand in the file but
            // would be silently passed over on import.
            Map.entry("tenantColumn", "tenant_column"),
            Map.entry("tenantKeyKind", "tenant_key_kind"),
            Map.entry("tenantKeyProperty", "tenant_key_property"),
            Map.entry("userColumn", "user_column"),
            // Trino: how Capisco signs in (a token file the platform mounts - a path, not a secret) and whether it
            // asks as the signed-in user.
            Map.entry("tokenFile", "token_file"),
            Map.entry("impersonateUser", "impersonate_user"));

    /** The connection mode a source has when none is stored (DataSource#getConnectionMode). */
    static final String DEFAULT_CONNECTION_MODE = ai.octryx.capisco.datamanagement.datasource.model.DataSource.DIRECT;

    /**
     * Whether a field of the file is a setting that may be compared with and applied to this environment - the one
     * rule for diff and pull. {@code useCustomUrl} only together with {@code connectionUrl}: when the URL is a
     * literal it stays at home, and so must the switch that says "use the URL".
     */
    static boolean travels(JsonNode content, String field) {
        if (field.equals("useCustomUrl")) {
            return content.has("connectionUrl");
        }
        if (field.equals("connectionMode")) {
            JsonNode v = content.get(field);
            return v != null && !v.isNull() && !v.asText().isBlank();
        }
        return true;
    }

    /** Values compared as the same setting: an empty connection mode is the default one. */
    static String comparable(String field, String value) {
        if (field.equals("connectionMode") && (value == null || value.isBlank())) {
            return DEFAULT_CONNECTION_MODE;
        }
        return normal(value);
    }

    static boolean empty(Object o) {
        return o == null || String.valueOf(o).isBlank();
    }

    static Integer intValue(JsonNode node, String field) {
        return node.has(field) && !node.get(field).isNull() ? node.get(field).asInt() : null;
    }

    /**
     * Columns of type jsonb: written as text, so Postgres needs the cast - without it the insert fails ("column is of
     * type jsonb but expression is of type character varying"), and with it null stays null.
     */
    static final Set<String> JSON_COLUMNS = Set.of("business_calendar.holidays", "business_calendar.working_hours");

    static String placeholder(String table, String field) {
        return JSON_COLUMNS.contains(table + "." + field) ? "CAST(:" + field + " AS jsonb)" : ":" + field;
    }

    static String variableName(String name) {
        return name.toUpperCase(Locale.ROOT).replaceAll("[^A-Z0-9]", "_");
    }

    static Set<String> keyList(JsonNode content, String field) {
        Set<String> keys = new HashSet<>();
        JsonNode list = content.get(field);
        if (list != null && list.isArray()) list.forEach(k -> keys.add(k.asText()));
        return keys;
    }

    /** A number from the file - or null when it is missing or empty. */
    static Long numberOrNull(JsonNode n, String field) {
        JsonNode w = n.get(field);
        if (w == null || w.isNull()) return null;
        if (w.isNumber()) return w.asLong();
        String text = w.asText();
        try {
            return text.isBlank() ? null : Long.valueOf(text.trim());
        } catch (NumberFormatException notANumber) {
            return null;
        }
    }

    static boolean flag(JsonNode n, String field, boolean ifMissing) {
        JsonNode w = n.get(field);
        return w == null || w.isNull() ? ifMissing : w.asBoolean(ifMissing);
    }

    /** The path below the module's folder - what the module itself uses. */
    static String withinModule(String path, ModuleConfiguration module) {
        return path.substring(("modules/" + module.configurationFolder() + "/").length());
    }

    /**
     * Whether two JSON values say the same thing. {@code null} and a missing field are the same thing here: a module
     * that leaves out what it has no value for and one that writes null mean the same, and treating them apart would
     * report a change on every import.
     */
    static boolean sameValue(JsonNode a, JsonNode b) {
        boolean aEmpty = a == null || a.isNull();
        boolean bEmpty = b == null || b.isNull();
        if (aEmpty || bEmpty) {
            return aEmpty && bEmpty;
        }
        if (a.isNumber() && b.isNumber()) {
            return a.decimalValue().compareTo(b.decimalValue()) == 0;
        }
        return a.equals(b);
    }

    /**
     * The message worth showing. The outermost exception of a failed write is usually Spring's wrapper, whose message
     * is about transactions.
     */
    static String rootCause(Throwable e) {
        Throwable deepest = e;
        while (deepest.getCause() != null && deepest.getCause() != deepest) {
            deepest = deepest.getCause();
        }
        String message = deepest.getMessage();
        return message == null || message.isBlank() ? e.toString() : message.trim();
    }

    static Object value(JsonNode n, String field) {
        JsonNode w = n.get(field);
        if (w == null || w.isNull()) return null;
        if (w.isBoolean()) return w.asBoolean();
        if (w.isInt() || w.isLong()) return w.asLong();
        return w.asText();
    }

    static String text(JsonNode n, String field) {
        JsonNode w = n.get(field);
        return w == null || w.isNull() ? null : w.asText();
    }

    static String normal(String s) {
        return s == null ? "" : s.trim();
    }

    static String shorten(String s) {
        if (s == null) return "(empty)";
        return s.length() > 40 ? s.substring(0, 40) + "..." : s;
    }

    static String area(String path) {
        return path.contains("/") ? path.substring(0, path.indexOf('/')) : "";
    }
}
