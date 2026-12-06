package ai.octryx.capisco.appbuilder.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.io.JsonStringEncoder;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.function.Function;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Fills ${field} (selected row), ${input.x} (dialog inputs), ${param.x} and ${filter.x} (page) into the templates of an
 * action button. Every placeholder becomes exactly one URL component or one JSON value, so a value cannot add structure.
 */
final class ActionTemplate {

    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([a-zA-Z_][a-zA-Z0-9_.]*)}");
    private static final Pattern JSON_NUMBER = Pattern.compile("-?(0|[1-9]\\d*)(\\.\\d+)?([eE][+-]?\\d+)?");
    private static final ObjectMapper MAPPER = new ObjectMapper();

    private ActionTemplate() {
    }

    /** For addresses: each value is URL-encoded, and placeholders may only stand in the path, query or fragment. */
    static String url(String template, Map<String, Object> row, Map<String, Object> inputs) {
        return url(template, key -> lookup(key, row, inputs));
    }

    /** Like {@link #url(String, Map, Map)}, with the value of each placeholder name taken from {@code values}. */
    static String url(String template, Function<String, Object> values) {
        Matcher m = PLACEHOLDER.matcher(template);
        if (m.find() && m.start() < pathStart(template)) {
            throw new IllegalArgumentException("A placeholder may not stand in the scheme or host of an address: "
                    + template);
        }
        m.reset();
        StringBuilder sb = new StringBuilder();
        while (m.find()) {
            String text = asText(values.apply(m.group(1)));
            m.appendReplacement(sb, Matcher.quoteReplacement(URLEncoder.encode(text, StandardCharsets.UTF_8)));
        }
        m.appendTail(sb);
        return sb.toString();
    }

    /** Index where the path begins: after scheme and host, or the end of the text when no path follows. */
    private static int pathStart(String template) {
        int scheme = template.indexOf("://");
        if (scheme < 0) {
            return template.startsWith("/") ? 0 : template.length();
        }
        for (int i = scheme + 3; i < template.length(); i++) {
            char c = template.charAt(i);
            if (c == '/' || c == '?' || c == '#') return i;
        }
        return template.length();
    }

    /**
     * For JSON bodies: inside a string literal the value is JSON-escaped, outside it becomes one JSON value
     * (number, boolean, null, object, array or quoted string).
     */
    static String json(String template, Map<String, Object> row, Map<String, Object> inputs) {
        return json(template, key -> lookup(key, row, inputs));
    }

    /** Like {@link #json(String, Map, Map)}, with the value of each placeholder name taken from {@code values}. */
    static String json(String template, Function<String, Object> values) {
        StringBuilder out = new StringBuilder(template.length() + 32);
        boolean inString = false;
        int i = 0;
        while (i < template.length()) {
            char c = template.charAt(i);
            if (c == '$') {
                Matcher m = PLACEHOLDER.matcher(template).region(i, template.length());
                if (m.lookingAt()) {
                    Object value = values.apply(m.group(1));
                    out.append(inString ? escape(asText(value)) : literal(value));
                    i = m.end();
                    continue;
                }
            }
            out.append(c);
            if (inString && c == '\\' && i + 1 < template.length()) {
                out.append(template.charAt(++i));
            } else if (c == '"') {
                inString = !inString;
            }
            i++;
        }
        return out.toString();
    }

    /** Row, dialog inputs and the page's parameters and filters of the request as one lookup. */
    static Function<String, Object> values(Map<String, Object> row, Map<String, Object> inputs,
                                           Map<String, String> params, Map<String, String> filters) {
        return key -> key.startsWith("param.") ? params.get(key.substring("param.".length()))
                : key.startsWith("filter.") ? filters.get(key.substring("filter.".length()))
                : lookup(key, row, inputs);
    }

    private static Object lookup(String key, Map<String, Object> row, Map<String, Object> inputs) {
        if (key.startsWith("input.")) return inputs != null ? inputs.get(key.substring("input.".length())) : null;
        return row != null ? row.get(key) : null;
    }

    private static String asText(Object value) {
        return value == null ? "" : String.valueOf(value);
    }

    private static String escape(String text) {
        return new String(JsonStringEncoder.getInstance().quoteAsString(text));
    }

    private static String literal(Object value) {
        if (value == null) return "null";
        if (value instanceof String s) {
            String t = s.trim();
            if (JSON_NUMBER.matcher(t).matches() || t.equals("true") || t.equals("false")) return t;
            return "\"" + escape(s) + "\"";
        }
        try {
            return MAPPER.writeValueAsString(value);
        } catch (JsonProcessingException e) {
            return "\"" + escape(String.valueOf(value)) + "\"";
        }
    }
}
