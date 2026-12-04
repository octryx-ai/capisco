package ai.octryx.capisco.appbuilder.pagecheck;

import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.json.JsonMapper;

import java.math.BigDecimal;
import java.math.BigInteger;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

/**
 * JavaScript semantics the page check depends on (whitespace, key order, number formatting, Number(), strict
 * JSON.parse). Keeps the rules identical to their TypeScript originals.
 */
final class Js {

    private Js() {
    }

    /** The characters JavaScript's {@code trim()} and {@code \s} treat as whitespace (ES2015+). */
    private static final String WS_CHARS =
            "\\t\\n\\x0B\\f\\r \\u00A0\\u1680\\u2000-\\u200A\\u2028\\u2029\\u202F\\u205F\\u3000\\uFEFF";

    /** JavaScript's {@code \s}, for use inside Java patterns. */
    static final String WS = "[" + WS_CHARS + "]";

    /** JavaScript's {@code [\s_]}. */
    static final String WS_OR_UNDERSCORE = "[" + WS_CHARS + "_]";

    private static final Pattern NON_WS = Pattern.compile("[^" + WS_CHARS + "]");

    /** {@code JSON.parse}: strict, the whole text must be one value. */
    private static final ObjectMapper STRICT = JsonMapper.builder()
            .enable(DeserializationFeature.FAIL_ON_TRAILING_TOKENS)
            .build();

    private static final Pattern DECIMAL = Pattern.compile("[+-]?(\\d+(\\.\\d*)?|\\.\\d+)([eE][+-]?\\d+)?");
    private static final Pattern HEX = Pattern.compile("0[xX][0-9a-fA-F]+");
    private static final Pattern OCTAL = Pattern.compile("0[oO][0-7]+");
    private static final Pattern BINARY = Pattern.compile("0[bB][01]+");

    // ------------------------------------------------------------------ text

    static boolean isWhitespace(char c) {
        return c == '\t' || c == '\n' || c == 0x0B || c == '\f' || c == '\r' || c == ' ' || c == ' '
                || c == ' ' || (c >= ' ' && c <= ' ') || c == ' ' || c == ' '
                || c == ' ' || c == ' ' || c == '　' || c == '﻿';
    }

    /** {@code String.prototype.trim}. */
    static String trim(String s) {
        int start = 0;
        int end = s.length();
        while (start < end && isWhitespace(s.charAt(start))) start++;
        while (end > start && isWhitespace(s.charAt(end - 1))) end--;
        return s.substring(start, end);
    }

    /** Index of the first non-whitespace character ({@code s.search(/\S/)}), or -1. */
    static int firstNonWhitespace(String s) {
        var m = NON_WS.matcher(s);
        return m.find() ? m.start() : -1;
    }

    static String lower(String s) {
        return s.toLowerCase(Locale.ROOT);
    }

    static String upper(String s) {
        return s.toUpperCase(Locale.ROOT);
    }

    // ------------------------------------------------------------------ JSON values

    static boolean isObject(JsonNode node) {
        return node != null && node.isObject();
    }

    /** Arrays and objects - what {@code typeof value === 'object' && value !== null} lets through. */
    static boolean isContainer(JsonNode node) {
        return node != null && node.isContainerNode();
    }

    /** A property of an object, or null when the node is no object or the key is absent. */
    static JsonNode get(JsonNode node, String key) {
        return isObject(node) ? node.get(key) : null;
    }

    /**
     * The {@code text()} helper of the TypeScript check: a trimmed, non-empty string, or a number written the way
     * JavaScript writes it; everything else is "not there".
     */
    static String text(JsonNode value) {
        if (value == null) return null;
        if (value.isTextual()) {
            String t = trim(value.textValue());
            return t.isEmpty() ? null : t;
        }
        if (value.isNumber()) return numberToString(value.doubleValue());
        return null;
    }

    /** {@code text(a) ?? text(b)}. */
    static String text(JsonNode first, JsonNode second) {
        String t = text(first);
        return t != null ? t : text(second);
    }

    /**
     * {@code asData}: a field that is sometimes an object and sometimes JSON text. A string that does not start like
     * JSON, or does not parse, is null; anything else is returned as it is.
     */
    static JsonNode asData(JsonNode value) {
        if (value == null || !value.isTextual()) return value;
        String t = trim(value.textValue());
        if (!t.startsWith("{") && !t.startsWith("[")) return null;
        try {
            return STRICT.readTree(t);
        } catch (Exception notJson) {
            return null;
        }
    }

    /** {@code JSON.parse} of a whole layout; throws on anything JavaScript would reject. */
    static JsonNode parse(String json) throws java.io.IOException {
        JsonNode node = STRICT.readTree(json);
        // Jackson reads empty input as "missing"; JSON.parse("") is a syntax error.
        if (node == null || node.isMissingNode()) throw new java.io.EOFException("no JSON value");
        return node;
    }

    /** {@code Object.entries}: integer-like keys first, ascending, then the others in insertion order. */
    static List<Map.Entry<String, JsonNode>> entries(JsonNode object) {
        List<Map.Entry<String, JsonNode>> indices = new ArrayList<>();
        List<Map.Entry<String, JsonNode>> others = new ArrayList<>();
        if (!isObject(object)) return indices;
        for (Map.Entry<String, JsonNode> e : object.properties()) {
            (isArrayIndex(e.getKey()) ? indices : others).add(e);
        }
        indices.sort(Comparator.comparingLong(e -> Long.parseLong(e.getKey())));
        indices.addAll(others);
        return indices;
    }

    /** A canonical array index: 0 .. 2^32-2 without leading zeros. */
    private static boolean isArrayIndex(String key) {
        int n = key.length();
        if (n == 0 || n > 10 || (n > 1 && key.charAt(0) == '0')) return false;
        for (int i = 0; i < n; i++) {
            char c = key.charAt(i);
            if (c < '0' || c > '9') return false;
        }
        return Long.parseLong(key) <= 4294967294L;
    }

    // ------------------------------------------------------------------ numbers

    /** {@code Number(value)} for what a layout can hold. */
    static double toNumber(JsonNode value) {
        if (value == null || value.isMissingNode()) return Double.NaN;
        if (value.isNull()) return 0;
        if (value.isBoolean()) return value.booleanValue() ? 1 : 0;
        if (value.isNumber()) return value.doubleValue();
        if (value.isTextual()) return toNumber(value.textValue());
        if (value.isArray()) {
            // Number([]) is 0, Number([x]) is Number(String(x)); more than one element joins with a comma - NaN.
            if (value.isEmpty()) return 0;
            if (value.size() == 1) {
                JsonNode only = value.get(0);
                if (only.isNull()) return 0;
                if (only.isNumber() || only.isTextual() || only.isArray()) return toNumber(only);
            }
        }
        return Double.NaN;
    }

    /** {@code Number(string)}. */
    static double toNumber(String s) {
        String t = trim(s);
        if (t.isEmpty()) return 0;
        switch (t) {
            case "Infinity", "+Infinity" -> { return Double.POSITIVE_INFINITY; }
            case "-Infinity" -> { return Double.NEGATIVE_INFINITY; }
            default -> { }
        }
        if (HEX.matcher(t).matches()) return new BigInteger(t.substring(2), 16).doubleValue();
        if (OCTAL.matcher(t).matches()) return new BigInteger(t.substring(2), 8).doubleValue();
        if (BINARY.matcher(t).matches()) return new BigInteger(t.substring(2), 2).doubleValue();
        if (DECIMAL.matcher(t).matches()) return Double.parseDouble(t);
        return Double.NaN;
    }

    /** {@code String(number)}. */
    static String numberToString(double d) {
        if (Double.isNaN(d)) return "NaN";
        if (Double.isInfinite(d)) return d > 0 ? "Infinity" : "-Infinity";
        if (d == 0) return "0";
        double abs = Math.abs(d);
        // Both languages print the shortest digits that read back as the same double (Java since 19); only the
        // layout differs - JavaScript pads with zeros up to 1e21 instead of switching to an exponent.
        BigDecimal exact = new BigDecimal(Double.toString(d)).stripTrailingZeros();
        if (abs >= 1e-6 && abs < 1e21) return exact.toPlainString();
        String digits = exact.unscaledValue().abs().toString();
        int exponent = digits.length() - 1 - exact.scale();
        String mantissa = digits.length() > 1 ? digits.charAt(0) + "." + digits.substring(1) : digits;
        return (d < 0 ? "-" : "") + mantissa + "e" + (exponent < 0 ? "-" : "+") + Math.abs(exponent);
    }

    /** A number for a message value: whole numbers as Long (so JSON shows 44, not 44.0). */
    static Number numberValue(double d) {
        if (d == Math.rint(d) && Math.abs(d) < 9.007199254740992E15) return (long) d;
        return d;
    }
}
