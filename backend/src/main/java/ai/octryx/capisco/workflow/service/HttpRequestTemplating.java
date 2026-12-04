package ai.octryx.capisco.workflow.service;

import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** Builds the parts of an HTTP node request (address, headers, body) from the flow variables and maps the answer. */
final class HttpRequestTemplating {

    private static final Pattern VARIABLE_PATTERN = Pattern.compile("\\$\\{([^}]+)\\}");
    private static final Pattern ABSOLUTE = Pattern.compile("^[A-Za-z][A-Za-z0-9+.-]*:");

    private HttpRequestTemplating() {
    }

    /** Joins a connection's base address and the node's path; full URLs are refused before this. */
    static String resolveAddress(String basis, String path) {
        String b = basis == null ? "" : basis.trim();
        String p = path == null ? "" : path.trim();
        if (p.isEmpty()) return b;
        if (b.endsWith("/") && p.startsWith("/")) return b + p.substring(1);
        if (!b.endsWith("/") && !p.startsWith("/")) return b + "/" + p;
        return b + p;
    }

    /** true for "scheme:..." and protocol-relative "//host" (also with backslashes). */
    static boolean isAbsolute(String template) {
        if (template == null) return false;
        String t = template.trim();
        return ABSOLUTE.matcher(t).find() || t.startsWith("//") || t.startsWith("\\") || t.startsWith("/\\");
    }

    /**
     * Resolves ${...} in an address with every value encoded: as a path segment before the "?" of the
     * template, as a query component after it. A value can therefore never add a host, path or parameter.
     */
    static String resolveUrl(String template, Map<String, Object> context) {
        if (template == null) return null;
        resolveVariables(template, context); // fails on a missing value
        int query = template.indexOf('?');
        Matcher matcher = VARIABLE_PATTERN.matcher(template);
        StringBuilder out = new StringBuilder();
        while (matcher.find()) {
            String value = String.valueOf(WorkflowValueResolver.value(context, matcher.group(1).trim()));
            String encoded = URLEncoder.encode(value, StandardCharsets.UTF_8);
            if (query < 0 || matcher.start() < query) {
                encoded = encoded.replace("+", "%20");
                if (encoded.equals(".") || encoded.equals("..")) encoded = encoded.replace(".", "%2E");
            }
            matcher.appendReplacement(out, Matcher.quoteReplacement(encoded));
        }
        matcher.appendTail(out);
        return out.toString();
    }

    /** Appends query parameters with each value URL-encoded on its own; null values are skipped. */
    static String withQuery(String url, Map<?, ?> query, Map<String, Object> context) {
        StringBuilder params = new StringBuilder();
        for (Map.Entry<?, ?> e : query.entrySet()) {
            Object raw = resolveVariables(e.getValue(), context);
            if (raw == null) continue;
            params.append(params.length() == 0 ? "" : "&")
                    .append(URLEncoder.encode(String.valueOf(e.getKey()), StandardCharsets.UTF_8))
                    .append("=")
                    .append(URLEncoder.encode(String.valueOf(raw), StandardCharsets.UTF_8));
        }
        if (params.length() == 0) {
            return url;
        }
        return url + (url.contains("?") ? "&" : "?") + params;
    }

    static Map<String, String> resolveHeaders(Map<String, String> headers, Map<String, Object> context) {
        Map<String, String> resolved = new HashMap<>();
        if (headers != null) {
            headers.forEach((key, value) -> resolved.put(key, resolveVariables(value, context)));
        }
        return resolved;
    }

    /** A placeholder without a value is an error, so a request with a missing identifier never leaves. */
    static String resolveVariables(String input, Map<String, Object> context) {
        if (input == null) {
            return null;
        }
        Matcher matcher = VARIABLE_PATTERN.matcher(input);
        StringBuilder missing = new StringBuilder();
        while (matcher.find()) {
            String name = matcher.group(1).trim();
            if (WorkflowValueResolver.value(context, name) == null) {
                missing.append(missing.length() == 0 ? "" : ", ").append(name);
            }
        }
        if (missing.length() > 0) {
            throw new IllegalArgumentException("No value for: " + missing);
        }
        return WorkflowValueResolver.interpolate(input, context);
    }

    @SuppressWarnings("unchecked")
    static Object resolveVariables(Object input, Map<String, Object> context) {
        if (input instanceof String s) {
            return resolveVariables(s, context);
        }
        if (input instanceof Map) {
            Map<String, Object> resolved = new HashMap<>();
            ((Map<String, Object>) input).forEach((key, value) -> resolved.put(key, resolveVariables(value, context)));
            return resolved;
        }
        if (input instanceof List) {
            return ((List<Object>) input).stream().map(item -> resolveVariables(item, context)).toList();
        }
        return input;
    }

    /** Maps response fields by simple paths such as {@code $.data.field}. */
    static Object applyResponseMapping(Object responseData, Map<String, String> mapping) {
        Map<String, Object> mappedData = new HashMap<>();
        mapping.forEach((targetField, sourcePath) -> {
            Object value = extractValueFromPath(responseData, sourcePath);
            if (value != null) {
                mappedData.put(targetField, value);
            }
        });
        return mappedData;
    }

    @SuppressWarnings("unchecked")
    private static Object extractValueFromPath(Object data, String path) {
        if (data == null || path == null) {
            return null;
        }
        String cleanPath = path.startsWith("$.") ? path.substring(2) : path;
        if (cleanPath.isEmpty()) {
            return data;
        }
        Object current = data;
        for (String part : cleanPath.split("\\.")) {
            if (current instanceof Map) {
                current = ((Map<String, Object>) current).get(part);
            } else {
                return null;
            }
        }
        return current;
    }
}
