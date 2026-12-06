package ai.octryx.capisco.connector.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.springframework.http.HttpStatus;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.connector.rest.RestConnector.*;

/** Fills the {name} placeholders of a {@link RestConnector.RestOperation}: path segments, URL, headers and body. */
final class RestRequestTemplates {

    private static final Pattern HEADER_NAME = Pattern.compile("[A-Za-z][A-Za-z0-9-]{0,63}");
    private static final Set<String> RESERVED_HEADERS = Set.of("authorization", "proxy-authorization", "cookie", "host",
            "content-length", "content-type", "accept", "connection", "transfer-encoding", "upgrade", "expect", "te",
            "trailer", "keep-alive");

    private RestRequestTemplates() {
    }

    static String segment(String value) {
        if (value.isEmpty() || ".".equals(value) || "..".equals(value)) {
            throw new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", "Invalid path value");
        }
        return URLEncoder.encode(value, StandardCharsets.UTF_8).replace("+", "%20");
    }

    static String substitute(String template, Map<String, String> values) {
        Matcher m = PLACEHOLDER.matcher(template);
        var sb = new StringBuilder();
        while (m.find()) m.appendReplacement(sb, Matcher.quoteReplacement(values.getOrDefault(m.group(1), "")));
        m.appendTail(sb);
        return sb.toString();
    }

    /**
     * Body template: strings get their placeholders filled; a field that is one absent placeholder is dropped. A
     * whole-field placeholder of a typed parameter becomes that JSON type (an empty value drops the field).
     */
    static JsonNode fill(JsonNode node, Map<String, String> values, RestParamRules rules) {
        if (node instanceof ObjectNode o) {
            var names = new ArrayList<String>();
            o.fieldNames().forEachRemaining(names::add);
            for (String name : names) {
                JsonNode child = o.get(name);
                String whole = wholePlaceholder(child);
                if (whole != null && (!values.containsKey(whole) || rules.typed(whole) && rules.node(whole, values.get(whole)) == null)) {
                    o.remove(name);
                    continue;
                }
                o.set(name, fill(child, values, rules));
            }
            return o;
        }
        if (node instanceof ArrayNode a) {
            for (int i = 0; i < a.size(); i++) a.set(i, fill(a.get(i), values, rules));
            return a;
        }
        String whole = wholePlaceholder(node);
        if (whole != null && rules.typed(whole) && values.containsKey(whole)) {
            JsonNode typed = rules.node(whole, values.get(whole));
            return typed == null ? JsonNodeFactory.instance.nullNode() : typed;
        }
        return node.isTextual() ? JsonNodeFactory.instance.textNode(substitute(node.asText(), values)) : node;
    }

    private static String wholePlaceholder(JsonNode node) {
        if (!node.isTextual()) return null;
        Matcher whole = PLACEHOLDER.matcher(node.asText());
        return whole.matches() ? whole.group(1) : null;
    }

    /** Header templates filled; an optional placeholder left empty drops its header, like a query entry. */
    static Map<String, String> headers(Map<String, String> templates, Map<String, String> values) {
        var out = new LinkedHashMap<String, String>();
        templates.forEach((name, template) -> {
            Matcher whole = PLACEHOLDER.matcher(template);
            if (whole.matches() && values.getOrDefault(whole.group(1), "").isEmpty()) return;
            out.put(name, substitute(template, values));
        });
        return out;
    }

    /** A header an operation may set: a plain name that is neither login, framing, cookie nor content negotiation. */
    static boolean headerAllowed(String name) {
        return name != null && HEADER_NAME.matcher(name).matches()
                && !RESERVED_HEADERS.contains(name.toLowerCase(Locale.ROOT));
    }

    static Set<String> placeholders(String text) {
        var out = new LinkedHashSet<String>();
        Matcher m = PLACEHOLDER.matcher(text);
        while (m.find()) out.add(m.group(1));
        return out;
    }
}
