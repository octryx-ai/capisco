package ai.octryx.capisco.connector.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import ai.octryx.capisco.moduleapi.connector.AuthMode;
import ai.octryx.capisco.moduleapi.connector.ColumnType;
import ai.octryx.capisco.moduleapi.connector.Connector;
import ai.octryx.capisco.moduleapi.connector.ConnectorCall;
import ai.octryx.capisco.moduleapi.connector.ConnectorColumn;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorOperation;
import ai.octryx.capisco.moduleapi.connector.ConnectorParam;
import ai.octryx.capisco.moduleapi.connector.ConnectorRows;
import ai.octryx.capisco.moduleapi.connector.ConnectorTarget;
import ai.octryx.capisco.moduleapi.connector.OperationKind;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Component;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.connector.rest.RestRequestTemplates.*;
import static ai.octryx.capisco.connector.rest.RestResponseReader.*;

/**
 * Generic REST/JSON connector. Its calls are declared per target in the server configuration
 * (method, path template, query, body template, typed parameters, row and column mapping) - the
 * browser can only pick a declared call and fill its parameters.
 */
@Component
public class RestConnector implements Connector {

    static final Pattern PLACEHOLDER = Pattern.compile("\\{([A-Za-z][A-Za-z0-9_]{0,40})}");
    static final Pattern PARAM_NAME = Pattern.compile("[A-Za-z][A-Za-z0-9_]{0,40}");
    static final Set<String> WRITE_METHODS = Set.of("POST", "PUT", "PATCH", "DELETE");
    static final int MAX_CELL = 2000;
    private static final ObjectMapper JSON = RestResponseReader.JSON;
    static final int MAX_JSON_CELL = 32768;

    @Override public String id() { return "rest"; }
    @Override public String label() { return "REST (JSON)"; }

    @Override
    public Set<AuthMode> authModes() {
        return EnumSet.allOf(AuthMode.class);
    }

    @Override
    public List<ConnectorOperation> operations(ConnectorTarget target) {
        var declared = target.operations();
        if (declared == null || declared.isEmpty())
            throw config("REST target declares no operations");
        var out = new ArrayList<ConnectorOperation>();
        for (var operation : declared) out.add(new RestOperation(JSON.valueToTree(operation)));
        return out;
    }

    static ConnectorException config(String message) {
        return new ConnectorException(
                HttpStatus.SERVICE_UNAVAILABLE.value(), "misconfigured", message);
    }

    /** A column of a READ call: where in each row object the value is, and its type. */
    record ColumnMap(ConnectorColumn column, String pointer) {}

    static final class RestOperation implements ConnectorOperation {
        final String id;
        final OperationKind kind;
        final String method;
        final String path;
        final Map<String, String> query = new LinkedHashMap<>();
        final Map<String, String> headers = new LinkedHashMap<>();
        final JsonNode body;
        final String rowsPointer;
        final List<ColumnMap> columns = new ArrayList<>();
        final Map<String, String> result = new LinkedHashMap<>();
        final Map<String, JsonNode> responseChecks = new LinkedHashMap<>();
        final List<ConnectorParam> params = new ArrayList<>();
        final RestParamRules rules = new RestParamRules();
        final String label, description;

        RestOperation(JsonNode n) {
            id = n.path("id").asText("");
            kind =
                    "WRITE".equals(n.path("kind").asText("READ"))
                            ? OperationKind.WRITE
                            : OperationKind.READ;
            if (!n.path("kind").isMissingNode()
                    && !Set.of("READ", "WRITE").contains(n.path("kind").asText()))
                throw config("kind must be READ or WRITE");
            method =
                    n.path("method")
                            .asText(kind == OperationKind.READ ? "GET" : "POST")
                            .toUpperCase(Locale.ROOT);
            if (kind == OperationKind.READ && !"GET".equals(method))
                throw config("READ calls use GET");
            if (kind == OperationKind.WRITE && !WRITE_METHODS.contains(method))
                throw config("WRITE calls use POST, PUT, PATCH or DELETE");
            path = n.path("path").asText("");
            if (!path.startsWith("/")
                    || path.contains("..")
                    || path.contains("?")
                    || path.contains("#"))
                throw config("path must start with / and carry no query");
            label = n.path("label").asText(id);
            description = n.path("description").asText("");
            for (var p : n.path("params")) {
                String name = p.path("name").asText("");
                if (!PARAM_NAME.matcher(name).matches()
                        || params.stream().anyMatch(x -> x.name().equals(name)))
                    throw config("Invalid or duplicate parameter " + name);
                List<String> options = null;
                if (p.path("options").isArray()) {
                    options = new ArrayList<>();
                    for (var o : p.path("options")) options.add(o.asText());
                }
                int max = Math.max(1, Math.min(p.path("maxLength").asInt(200), 2000));
                params.add(
                        new ConnectorParam(
                                name,
                                p.path("required").asBoolean(false),
                                p.path("label").asText(name),
                                options,
                                max));
                rules.declare(name, p);
            }
            var it = n.path("query").fields();
            while (it.hasNext()) {
                var e = it.next();
                if (!e.getValue().isValueNode()) throw config("query values are text templates");
                query.put(e.getKey(), e.getValue().asText());
            }
            var hs = n.path("headers").fields();
            while (hs.hasNext()) {
                var e = hs.next();
                if (!e.getValue().isValueNode()) throw config("header values are text templates");
                if (!headerAllowed(e.getKey())) throw config("Header " + e.getKey() + " is not allowed");
                headers.put(e.getKey(), e.getValue().asText());
            }
            body = n.has("body") ? n.get("body") : null;
            if (body != null && kind == OperationKind.READ) throw config("READ calls have no body");
            rowsPointer = n.path("rows").asText("");
            if (n.has("responseChecks")) {
                if (kind != OperationKind.READ || !n.get("responseChecks").isObject())
                    throw config("responseChecks is a READ-only pointer map");
                var checks = n.get("responseChecks").fields();
                while (checks.hasNext()) {
                    var check = checks.next();
                    try { com.fasterxml.jackson.core.JsonPointer.compile(check.getKey()); }
                    catch (IllegalArgumentException e) {
                        throw config("Invalid response check pointer");
                    }
                    if (!check.getValue().isValueNode())
                        throw config("Response checks compare scalar JSON values");
                    responseChecks.put(check.getKey(), check.getValue());
                }
            }
            for (var c : n.path("columns")) {
                String name = c.path("name").asText("");
                if (!PARAM_NAME.matcher(name).matches()) throw config("Invalid column " + name);
                ColumnType type;
                try {
                    type = ColumnType.valueOf(c.path("type").asText("string"));
                } catch (Exception e) {
                    throw config("Invalid column type for " + name);
                }
                columns.add(
                        new ColumnMap(
                                new ConnectorColumn(name, type, c.path("label").asText(name)),
                                c.path("pointer").asText("/" + name)));
            }
            if (kind == OperationKind.READ && columns.isEmpty())
                throw config("READ call " + id + " declares no columns");
            var r = n.path("result").fields();
            while (r.hasNext()) {
                var e = r.next();
                if (!PARAM_NAME.matcher(e.getKey()).matches())
                    throw config("Invalid result name " + e.getKey());
                result.put(e.getKey(), e.getValue().asText());
            }
            // Every placeholder must be a declared parameter; path placeholders must be required.
            var declared = new HashSet<String>();
            params.forEach(p -> declared.add(p.name()));
            for (String name : placeholders(path)) {
                if (!declared.contains(name))
                    throw config("Unknown placeholder {" + name + "} in path");
                if (params.stream().noneMatch(p -> p.name().equals(name) && p.required()))
                    throw config("Path parameter " + name + " must be required");
            }
            for (var v : query.values())
                for (String name : placeholders(v))
                    if (!declared.contains(name))
                        throw config("Unknown placeholder {" + name + "} in query");
            for (var v : headers.values())
                for (String name : placeholders(v))
                    if (!declared.contains(name))
                        throw config("Unknown placeholder {" + name + "} in a header");
            if (body != null)
                for (String name : placeholders(body.toString()))
                    if (!declared.contains(name))
                        throw config("Unknown placeholder {" + name + "} in body");
        }

        @Override public String id() { return id; }
        @Override public OperationKind kind() { return kind; }
        @Override public String label() { return label; }
        @Override public String description() { return description; }
        @Override public List<ConnectorParam> params() { return List.copyOf(params); }
        @Override public List<ConnectorColumn> columns() { return columns.stream().map(ColumnMap::column).toList(); }

        @Override
        public ConnectorRows read(ConnectorCall call) {
            rules.check(call.params());
            var response = call.target().sendWithHeaders(method, url(call.params()), null, headers(headers, call.params()));
            requireOk(response);
            if (!response.json())
                throw new ConnectorException(
                        HttpStatus.BAD_GATEWAY.value(),
                        "notJson",
                        "The target did not answer JSON");
            JsonNode root = parse(response);
            for (var check : responseChecks.entrySet())
                if (!root.at(check.getKey()).equals(check.getValue()))
                    throw new ConnectorException(
                            HttpStatus.BAD_GATEWAY.value(),
                            "unexpectedAnswer",
                            "The response does not meet its declared completeness contract");
            JsonNode array = rowsPointer.isEmpty() ? root : root.at(rowsPointer);
            if (array.isMissingNode() || array.isNull()) array = JsonNodeFactory.instance.arrayNode();
            if (array.isObject()) array = JsonNodeFactory.instance.arrayNode().add(array);
            if (!array.isArray())
                throw new ConnectorException(
                        HttpStatus.BAD_GATEWAY.value(), "unexpectedAnswer", "Rows are not a list");
            var rows = new ArrayList<Map<String, Object>>();
            for (var item : array) {
                if (rows.size() >= call.limit()) break;
                var row = new LinkedHashMap<String, Object>();
                for (var c : columns) row.put(c.column().name(), cell(item.at(c.pointer()), c.column().type()));
                rows.add(row);
            }
            return new ConnectorRows(
                    rows,
                    array.size() > rows.size(),
                    method + " " + call.target().targetRef() + " " + path);
        }

        @Override
        public Map<String, Object> write(ConnectorCall call) {
            rules.check(call.params());
            byte[] payload = null;
            if (body != null) {
                try {
                    payload = JSON.writeValueAsBytes(fill(body.deepCopy(), call.params(), rules));
                } catch (ConnectorException e) {
                    throw e;
                } catch (Exception e) {
                    throw new ConnectorException(
                            HttpStatus.BAD_REQUEST.value(),
                            "invalidParams",
                            "Body could not be built");
                }
            }
            var response = call.target().sendWithHeaders(method, url(call.params()), payload, headers(headers, call.params()));
            requireOk(response);
            var out = new LinkedHashMap<String, Object>();
            out.put("status", response.status());
            if (!result.isEmpty()) {
                if (!response.json())
                    throw new ConnectorException(
                            HttpStatus.BAD_GATEWAY.value(),
                            "notJson",
                            "The target did not answer JSON");
                JsonNode root = parse(response);
                result.forEach((name, pointer) -> out.put(name, cell(root.at(pointer), ColumnType.string)));
            }
            return out;
        }

        /** Path with encoded segments plus the declared query; an optional placeholder left empty drops its query entry. */
        String url(Map<String, String> values) {
            Matcher m = PLACEHOLDER.matcher(path);
            var sb = new StringBuilder();
            while (m.find())
                m.appendReplacement(
                        sb, Matcher.quoteReplacement(segment(values.getOrDefault(m.group(1), ""))));
            m.appendTail(sb);
            var q = new StringJoiner("&");
            query.forEach(
                    (name, template) -> {
                        Matcher whole = PLACEHOLDER.matcher(template);
                        if (whole.matches() && values.getOrDefault(whole.group(1), "").isEmpty())
                            return;
                        q.add(
                                URLEncoder.encode(name, StandardCharsets.UTF_8)
                                        + "="
                                        + URLEncoder.encode(
                                                substitute(template, values),
                                                StandardCharsets.UTF_8));
                    });
            return q.length() == 0 ? sb.toString() : sb + "?" + q;
        }
    }
}
