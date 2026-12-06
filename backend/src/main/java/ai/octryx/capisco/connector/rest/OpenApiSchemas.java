package ai.octryx.capisco.connector.rest;

import java.util.*;

/** Schema reading for {@link OpenApiImport}: local {@code $ref}s, JSON content, properties and naming helpers. */
final class OpenApiSchemas {

    private final Map<String, Object> doc;
    private final List<String> warnings;

    OpenApiSchemas(Map<String, Object> doc, List<String> warnings) {
        this.doc = doc;
        this.warnings = warnings;
    }

    static Map<String, Object> param(String name, boolean required, Map<String, Object> schema, String description) {
        var p = new LinkedHashMap<String, Object>();
        p.put("name", name);
        p.put("required", required);
        p.put("label", name);
        String pattern = text(schema.get("pattern"));
        if (!pattern.isEmpty()) {
            try {
                java.util.regex.Pattern.compile(pattern);
                p.put("pattern", pattern);
            } catch (Exception ignored) {
                // A pattern Java cannot read is dropped; the target still validates.
            }
        }
        var options = list(schema.get("enum"));
        if (!options.isEmpty() && options.size() <= 100) p.put("options", options.stream().map(String::valueOf).toList());
        Object max = schema.get("maxLength");
        p.put("maxLength", max instanceof Number n ? Math.max(1, Math.min(n.intValue(), 2000)) : 200);
        String type = type(schema);
        if (Set.of("integer", "number", "boolean").contains(type)) {
            p.put("type", type);
            if (!"boolean".equals(type)) {
                if (schema.get("minimum") instanceof Number low) p.put("minimum", low);
                if (schema.get("maximum") instanceof Number high) p.put("maximum", high);
            }
        }
        return p;
    }

    static Map<String, Object> column(String name, String pointer, Map<String, Object> schema, Set<String> taken) {
        String local = sanitize(name, "c");
        String unique = local;
        for (int i = 2; !taken.add(unique); i++) unique = local + "_" + i;
        String type = switch (type(schema)) {
            case "integer", "number" -> "number";
            case "boolean" -> "bool";
            default -> "date-time".equals(text(schema.get("format"))) ? "timestamp" : "string";
        };
        var c = new LinkedHashMap<String, Object>();
        c.put("name", unique);
        c.put("pointer", pointer);
        c.put("type", type);
        c.put("label", name);
        return c;
    }

    /** Lower-case names of headers that carry an API key of the document's security schemes. */
    Set<String> loginHeaders() {
        var out = new HashSet<String>();
        for (var scheme : map(map(doc.get("components")).get("securitySchemes")).values()) {
            var s = map(resolve(scheme));
            if ("apiKey".equals(text(s.get("type"))) && "header".equals(text(s.get("in"))))
                out.add(text(s.get("name")).toLowerCase(Locale.ROOT));
        }
        return out;
    }

    /** The JSON schema of a request body or response object (application/json or *+json). */
    Map<String, Object> jsonSchema(Map<String, Object> holder) {
        for (var e : map(holder.get("content")).entrySet()) {
            String type = e.getKey().toLowerCase(Locale.ROOT);
            if (type.startsWith("application/json") || type.matches("application/[a-z0-9.+-]+\\+json.*")) {
                return map(resolve(map(e.getValue()).get("schema")));
            }
        }
        return Map.of();
    }

    Map<String, Object> properties(Map<String, Object> schema) {
        var out = new LinkedHashMap<String, Object>(map(schema.get("properties")));
        for (var part : list(schema.get("allOf"))) out.putAll(map(map(resolve(part)).get("properties")));
        return out;
    }

    boolean scalar(Object schema) {
        return Set.of("string", "integer", "number", "boolean").contains(type(map(resolve(schema))));
    }

    static String type(Map<String, Object> schema) {
        Object t = schema.get("type");
        if (t instanceof List<?> l) return l.stream().map(String::valueOf).filter(x -> !"null".equals(x)).findFirst().orElse("");
        if (t == null && schema.containsKey("properties")) return "object";
        return t == null ? "" : String.valueOf(t);
    }

    /** Follows local {@code $ref}s ("#/components/..."), at most 20 deep; remote ones resolve to nothing. */
    Object resolve(Object value) {
        Object current = value;
        for (int depth = 0; depth < 20; depth++) {
            if (!(current instanceof Map<?, ?> m) || !(m.get("$ref") instanceof String ref)) return current;
            if (!ref.startsWith("#/")) { warnings.add("External reference " + ref + " is not followed"); return Map.of(); }
            Object target = doc;
            for (String part : ref.substring(2).split("/")) {
                target = map(target).get(part.replace("~1", "/").replace("~0", "~"));
                if (target == null) return Map.of();
            }
            current = target;
        }
        warnings.add("Reference chain too deep");
        return Map.of();
    }

    static String uniqueId(String operationId, String method, String path, Set<String> taken) {
        String base = operationId.isEmpty() ? method + "-" + path : operationId;
        String kebab = base.replaceAll("([a-z0-9])([A-Z])", "$1-$2").toLowerCase(Locale.ROOT)
                .replaceAll("[^a-z0-9]+", "-").replaceAll("^-+|-+$", "");
        if (kebab.isEmpty() || !Character.isLetter(kebab.charAt(0))) kebab = "op-" + kebab;
        if (kebab.length() > 56) kebab = kebab.substring(0, 56).replaceAll("-+$", "");
        String id = kebab;
        for (int i = 2; !taken.add(id); i++) id = kebab + "-" + i;
        return id;
    }

    /** Spec name → a parameter name the REST connector accepts, unique within the operation. */
    static String paramName(String name, Map<String, String> taken) {
        String local = sanitize(name, "p");
        String unique = local;
        for (int i = 2; taken.containsValue(unique); i++) unique = local + "_" + i;
        taken.put(name, unique);
        return unique;
    }

    static String sanitize(String name, String prefix) {
        String s = name.replaceAll("[^A-Za-z0-9_]+", "_").replaceAll("^_+|_+$", "");
        if (s.isEmpty() || !Character.isLetter(s.charAt(0))) s = prefix + "_" + s;
        return s.length() > 41 ? s.substring(0, 41) : s;
    }

    static String escape(String key) {
        return key.replace("~", "~0").replace("/", "~1");
    }

    @SuppressWarnings("unchecked")
    static Map<String, Object> map(Object o) {
        if (o instanceof Map<?, ?> m) {
            var out = new LinkedHashMap<String, Object>();
            m.forEach((k, v) -> out.put(String.valueOf(k), v));
            return out;
        }
        return Map.of();
    }

    static List<Object> list(Object o) {
        return o instanceof List<?> l ? new ArrayList<>(l) : List.of();
    }

    static String text(Object o) {
        return o == null ? "" : String.valueOf(o).trim();
    }
}
