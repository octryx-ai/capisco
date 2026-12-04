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

import static ai.octryx.capisco.connector.rest.RestConnector.*;

/** Fills the {name} placeholders of a {@link RestConnector.RestOperation}: path segments, URL and body template. */
final class RestRequestTemplates {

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

    /** Body template: strings get their placeholders filled; a field that is one absent placeholder is dropped. */
    static JsonNode fill(JsonNode node, Map<String, String> values) {
        if (node instanceof ObjectNode o) {
            var names = new ArrayList<String>();
            o.fieldNames().forEachRemaining(names::add);
            for (String name : names) {
                JsonNode child = o.get(name);
                if (child.isTextual()) {
                    Matcher whole = PLACEHOLDER.matcher(child.asText());
                    if (whole.matches() && !values.containsKey(whole.group(1))) {
                        o.remove(name);
                        continue;
                    }
                }
                o.set(name, fill(child, values));
            }
            return o;
        }
        if (node instanceof ArrayNode a) {
            for (int i = 0; i < a.size(); i++) a.set(i, fill(a.get(i), values));
            return a;
        }
        return node.isTextual() ? JsonNodeFactory.instance.textNode(substitute(node.asText(), values)) : node;
    }

    static Set<String> placeholders(String text) {
        var out = new LinkedHashSet<String>();
        Matcher m = PLACEHOLDER.matcher(text);
        while (m.find()) out.add(m.group(1));
        return out;
    }
}
