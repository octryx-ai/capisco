package ai.octryx.capisco.connector.rest;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.springframework.http.HttpStatus;
import org.yaml.snakeyaml.LoaderOptions;
import org.yaml.snakeyaml.Yaml;
import org.yaml.snakeyaml.constructor.SafeConstructor;

import java.net.URI;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Matcher;

import static ai.octryx.capisco.connector.rest.OpenApiSchemas.*;

/**
 * OpenAPI 3 (JSON or YAML) → REST connector operations, as a proposal the admin reviews in the
 * operations editor before saving. Nothing is stored here and nothing is fetched: the document
 * arrives as text (pasted, uploaded, or loaded by the caller through a service connection).
 */
public final class OpenApiImport {

    public static final int MAX_SPEC_BYTES = 1_048_576;
    static final int MAX_OPERATIONS = 200;
    static final int MAX_COLUMNS = 30;

    /** Plain types only: Spring Boot 4 serialises the answer with Jackson 3. */
    public record Preview(String title, String version, String basePath, List<Proposal> operations, List<String> warnings) {}

    public record Proposal(String id, String kind, String method, String path, String summary, boolean importable,
                           Map<String, Object> operation, List<String> warnings) {}

    private static final ObjectMapper JSON = new ObjectMapper();
    private static final Set<String> METHODS = Set.of("get", "post", "put", "patch", "delete");

    private final Map<String, Object> doc;
    private final List<String> warnings = new ArrayList<>();
    private final OpenApiSchemas schemas;

    private OpenApiImport(Map<String, Object> doc) {
        this.doc = doc;
        this.schemas = new OpenApiSchemas(doc, warnings);
    }

    public static Preview preview(String text) {
        if (text == null || text.isBlank()) throw bad("openapiEmpty", "No OpenAPI document");
        if (text.getBytes(StandardCharsets.UTF_8).length > MAX_SPEC_BYTES)
            throw bad("openapiTooLarge", "The document is larger than 1 MiB");
        Object parsed;
        try {
            var options = new LoaderOptions();
            options.setAllowDuplicateKeys(false);
            options.setMaxAliasesForCollections(50);
            options.setNestingDepthLimit(60);
            options.setCodePointLimit(MAX_SPEC_BYTES + 1024);
            parsed = new Yaml(new SafeConstructor(options)).load(text);
        } catch (Exception e) {
            throw bad("openapiInvalid", "The document is neither valid JSON nor YAML");
        }
        if (!(parsed instanceof Map<?, ?> map))
            throw bad("openapiInvalid", "The document is not an OpenAPI object");
        @SuppressWarnings("unchecked") var doc = (Map<String, Object>) map;
        String version = String.valueOf(doc.getOrDefault("openapi", ""));
        if (!version.startsWith("3."))
            throw bad("openapiUnsupported", "Only OpenAPI 3 is supported (swagger 2 is not)");
        return new OpenApiImport(doc).build();
    }

    private Preview build() {
        var info = map(doc.get("info"));
        String basePath = basePath();
        var proposals = new ArrayList<Proposal>();
        var ids = new HashSet<String>();
        var paths = map(doc.get("paths"));
        outer:
        for (var pathEntry : paths.entrySet()) {
            var item = map(schemas.resolve(pathEntry.getValue()));
            var shared = list(item.get("parameters"));
            for (var m : item.entrySet()) {
                String method = m.getKey().toLowerCase(Locale.ROOT);
                if (!METHODS.contains(method)) continue;
                if (proposals.size() >= MAX_OPERATIONS) {
                    warnings.add("Only the first " + MAX_OPERATIONS + " operations are listed");
                    break outer;
                }
                proposals.add(proposal(basePath, pathEntry.getKey(), method, map(schemas.resolve(m.getValue())), shared, ids));
            }
        }
        if (proposals.isEmpty())
            warnings.add("The document declares no GET, POST, PUT, PATCH or DELETE operations");
        return new Preview(
                text(info.get("title")),
                text(info.get("version")),
                basePath,
                proposals,
                List.copyOf(warnings));
    }

    /** Path part of the first server; the host itself comes from the service connection. */
    private String basePath() {
        var servers = list(doc.get("servers"));
        if (servers.isEmpty()) return "";
        var server = map(servers.getFirst());
        String url = text(server.get("url"));
        var vars = map(server.get("variables"));
        Matcher m = RestConnector.PLACEHOLDER.matcher(url);
        var sb = new StringBuilder();
        while (m.find()) {
            String def = text(map(vars.get(m.group(1))).get("default"));
            if (def.isEmpty())
                warnings.add(
                        "Server variable {" + m.group(1) + "} has no default and was left out");
            m.appendReplacement(sb, Matcher.quoteReplacement(def));
        }
        m.appendTail(sb);
        String path;
        try {
            var uri = URI.create(sb.toString().trim());
            path = uri.isAbsolute() ? Objects.toString(uri.getRawPath(), "") : sb.toString().trim();
        } catch (Exception e) {
            warnings.add("The server URL could not be read; paths are taken as declared");
            return "";
        }
        if (!path.startsWith("/")) path = path.isEmpty() ? "" : "/" + path;
        while (path.endsWith("/")) path = path.substring(0, path.length() - 1);
        if (!path.isEmpty())
            warnings.add("Paths are prefixed with " + path + " from the first server entry");
        return path;
    }

    private Proposal proposal(String basePath, String specPath, String method, Map<String, Object> op, List<Object> shared, Set<String> ids) {
        var notes = new ArrayList<String>();
        boolean read = "get".equals(method);
        String summary = text(op.get("summary"));
        String id = uniqueId(text(op.get("operationId")), method, specPath, ids);
        String rawPath = basePath + specPath;

        // Parameters: path-level ones first, the operation's own override by (in, name).
        var byKey = new LinkedHashMap<String, Map<String, Object>>();
        for (var p : shared) { var r = map(schemas.resolve(p));
            byKey.put(text(r.get("in")) + ":" + text(r.get("name")), r);
        }
        for (var p : list(op.get("parameters"))) {
            var r = map(schemas.resolve(p));
            byKey.put(text(r.get("in")) + ":" + text(r.get("name")), r);
        }

        var params = new ArrayList<Map<String, Object>>();
        var names = new HashMap<String, String>();
        var query = new LinkedHashMap<String, Object>();
        var headers = new LinkedHashMap<String, Object>();
        String path = rawPath;
        for (var p : byKey.values()) {
            String in = text(p.get("in")), name = text(p.get("name"));
            boolean header = "header".equals(in) && RestRequestTemplates.headerAllowed(name)
                    && !schemas.loginHeaders().contains(name.toLowerCase(Locale.ROOT));
            if (!"path".equals(in) && !"query".equals(in) && !header) {
                if (!name.isEmpty())
                    notes.add(
                            in
                                    + " parameter "
                                    + name
                                    + " is not mapped (logins and content headers belong to the service connection)");
                continue;
            }
            String local = paramName(name, names);
            if (!local.equals(name))
                notes.add("Parameter " + name + " is called " + local + " here");
            params.add(
                    param(
                            local,
                            "path".equals(in) || Boolean.TRUE.equals(p.get("required")),
                            map(schemas.resolve(p.get("schema"))),
                            text(p.get("description"))));
            if ("path".equals(in)) path = path.replace("{" + name + "}", "{" + local + "}");
            else if (header) headers.put(name, "{" + local + "}");
            else query.put(name, "{" + local + "}");
        }
        // A path placeholder the spec forgot to declare becomes a required parameter.
        Matcher undeclared = java.util.regex.Pattern.compile("\\{([^}/]+)}").matcher(path);
        var missing = new ArrayList<String>();
        while (undeclared.find()) if (names.values().stream().noneMatch(undeclared.group(1)::equals)) missing.add(undeclared.group(1));
        for (String name : missing) {
            String local = paramName(name, names);
            params.add(param(local, true, Map.of(), ""));
            path = path.replace("{" + name + "}", "{" + local + "}");
            notes.add(
                    "Path placeholder {"
                            + name
                            + "} was not declared and became a required parameter");
        }

        var operation = new LinkedHashMap<String, Object>();
        operation.put("id", id);
        operation.put("kind", read ? "READ" : "WRITE");
        operation.put("method", method.toUpperCase(Locale.ROOT));
        operation.put("path", path);
        String label = summary.isEmpty() ? id : summary;
        operation.put("label", label);
        String description = text(op.get("description"));
        if (!description.isEmpty()) {
            String shortText = description.length() > 300 ? description.substring(0, 300) : description;
            operation.put("description", shortText);
        }
        if (!query.isEmpty()) operation.put("query", query);
        if (!headers.isEmpty()) operation.put("headers", headers);

        var answer =
                schemas.jsonSchema(
                        map(
                                schemas.resolve(
                                        map(op.get("responses")).entrySet().stream()
                                                .filter(e -> e.getKey().startsWith("2"))
                                                .sorted(Map.Entry.comparingByKey())
                                                .map(Map.Entry::getValue)
                                                .findFirst()
                                                .orElse(map(op.get("responses")).get("default")))));
        if (read) {
            readMapping(answer, operation, notes);
        } else {
            var body = schemas.jsonSchema(map(schemas.resolve(op.get("requestBody"))));
            if (!body.isEmpty()) bodyTemplate(body, params, names, operation, notes);
            var result = new LinkedHashMap<String, Object>();
            for (var e : schemas.properties(answer).entrySet()) {
                if (result.size() >= 5) break;
                if (schemas.scalar(e.getValue())
                        && RestConnector.PARAM_NAME.matcher(e.getKey()).matches())
                    result.put(e.getKey(), "/" + escape(e.getKey()));
            }
            if (!result.isEmpty()) operation.put("result", result);
        }
        operation.put("params", params);

        boolean importable = true;
        try {
            new RestConnector.RestOperation(JSON.valueToTree(operation));
        } catch (ConnectorException e) {
            importable = false;
            notes.add("Not importable as is: " + e.getMessage());
        }
        return new Proposal(
                id,
                read ? "READ" : "WRITE",
                method.toUpperCase(Locale.ROOT),
                path,
                summary,
                importable,
                operation,
                List.copyOf(notes));
    }

    private void readMapping(Map<String, Object> schema, Map<String, Object> operation, List<String> notes) {
        String rows = "";
        Map<String, Object> item = schema;
        if ("array".equals(type(schema))) {
            item = map(schemas.resolve(schema.get("items")));
        } else {
            // The first list of objects in the answer, at most one level deep ({items: [..]} or {data: {items: [..]}}).
            var found = listOfObjects(schema, "");
            if (found == null) {
                for (var e : schemas.properties(schema).entrySet()) {
                    var s = map(schemas.resolve(e.getValue()));
                    if ("object".equals(type(s))
                            && (found = listOfObjects(s, "/" + escape(e.getKey()))) != null) break;
                }
            }
            if (found != null) {
                rows = found.getKey();
                item = found.getValue();
            }
        }
        operation.put("rows", rows);
        var columns = new ArrayList<Map<String, Object>>();
        var taken = new HashSet<String>();
        for (var e : schemas.properties(item).entrySet()) {
            if (columns.size() >= MAX_COLUMNS) {
                notes.add("Only the first " + MAX_COLUMNS + " columns are proposed");
                break; }
            var s = map(schemas.resolve(e.getValue()));
            if (schemas.scalar(s)) {
                columns.add(column(e.getKey(), "/" + escape(e.getKey()), s, taken));
            } else if ("object".equals(type(s))) {
                for (var inner : schemas.properties(s).entrySet()) {
                    if (columns.size() >= MAX_COLUMNS) break;
                    var is = map(schemas.resolve(inner.getValue()));
                    if (schemas.scalar(is))
                        columns.add(
                                column(
                                        e.getKey() + "_" + inner.getKey(),
                                        "/" + escape(e.getKey()) + "/" + escape(inner.getKey()),
                                        is,
                                        taken));
                }
            }
        }
        if (columns.isEmpty())
            notes.add("No columns could be derived from the answer - add them in the editor");
        if (!rows.isEmpty()) notes.add("Rows are read from " + rows);
        operation.put("columns", columns);
    }

    private Map.Entry<String, Map<String, Object>> listOfObjects(Map<String, Object> schema, String prefix) {
        for (var e : schemas.properties(schema).entrySet()) {
            var s = map(schemas.resolve(e.getValue()));
            var items = map(schemas.resolve(s.get("items")));
            if ("array".equals(type(s)) && "object".equals(type(items)))
                return Map.entry(prefix + "/" + escape(e.getKey()), items);
        }
        return null;
    }

    private void bodyTemplate(Map<String, Object> schema, List<Map<String, Object>> params, Map<String, String> names,
                              Map<String, Object> operation, List<String> notes) {
        var required =
                new HashSet<>(list(schema.get("required")).stream().map(String::valueOf).toList());
        var body = new LinkedHashMap<String, Object>();
        for (var e : schemas.properties(schema).entrySet()) {
            var s = map(schemas.resolve(e.getValue()));
            if (!schemas.scalar(s)) {
                notes.add("Body field " + e.getKey() + " is not a simple value and was left out");
                continue; }
            if (Boolean.TRUE.equals(s.get("readOnly"))) continue;
            String local =
                    paramName(
                            names.containsKey(e.getKey()) ? e.getKey() + "_body" : e.getKey(),
                            names);
            params.add(param(local, required.contains(e.getKey()), s, text(s.get("description"))));
            body.put(e.getKey(), "{" + local + "}");
        }
        if (!body.isEmpty()) operation.put("body", body);
    }


    private static ConnectorException bad(String code, String message) {
        return new ConnectorException(HttpStatus.BAD_REQUEST.value(), code, message);
    }
}
