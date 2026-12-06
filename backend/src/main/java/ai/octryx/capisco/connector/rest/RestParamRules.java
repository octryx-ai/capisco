package ai.octryx.capisco.connector.rest;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import org.springframework.http.HttpStatus;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;

import static ai.octryx.capisco.connector.rest.RestConnector.config;

/**
 * Declared checks of REST operation parameters: format pattern, value type (string, integer, number, boolean) and
 * numeric range. A typed parameter that fills a whole body field is sent as that JSON type, not as text.
 */
final class RestParamRules {

    enum Type { STRING, INTEGER, NUMBER, BOOLEAN }

    private record Rule(Type type, BigDecimal minimum, BigDecimal maximum) {}

    private static final Pattern INTEGER = Pattern.compile("-?\\d{1,30}");

    private final Map<String, Pattern> patterns = new HashMap<>();
    private final Map<String, Rule> rules = new HashMap<>();

    /** Reads {@code pattern}, {@code type}, {@code minimum} and {@code maximum} of one parameter declaration. */
    void declare(String name, JsonNode p) {
        if (p.hasNonNull("pattern")) {
            try {
                patterns.put(name, Pattern.compile(p.path("pattern").asText()));
            } catch (Exception e) {
                throw config("Invalid pattern for " + name);
            }
        }
        Type type;
        try {
            type = Type.valueOf(p.path("type").asText("string").toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException e) {
            throw config("Invalid type for " + name + " (string, integer, number or boolean)");
        }
        BigDecimal min = bound(name, p.get("minimum"), type);
        BigDecimal max = bound(name, p.get("maximum"), type);
        if (type != Type.STRING || min != null || max != null) rules.put(name, new Rule(type, min, max));
    }

    private static BigDecimal bound(String name, JsonNode value, Type type) {
        if (value == null || value.isNull()) return null;
        if (!value.isNumber() || (type != Type.INTEGER && type != Type.NUMBER)) {
            throw config("minimum and maximum of " + name + " need a numeric type and a number");
        }
        return value.decimalValue();
    }

    /** Refuses values that break their declaration; an empty value is "not given" and checked by required only. */
    void check(Map<String, String> values) {
        patterns.forEach((name, pattern) -> {
            String v = values.get(name);
            if (v != null && !pattern.matcher(v).matches()) throw invalid("Parameter " + name + " has an invalid format");
        });
        rules.forEach((name, rule) -> {
            String v = values.get(name);
            if (v != null && !v.isBlank()) typed(name, rule, v.trim());
        });
    }

    /** The value as the JSON type of its declaration; null when the value is empty (the field is left out). */
    JsonNode node(String name, String value) {
        Rule rule = rules.get(name);
        if (rule == null || rule.type() == Type.STRING) return JsonNodeFactory.instance.textNode(value);
        if (value == null || value.isBlank()) return null;
        return typed(name, rule, value.trim());
    }

    boolean typed(String name) {
        Rule rule = rules.get(name);
        return rule != null && rule.type() != Type.STRING;
    }

    private static JsonNode typed(String name, Rule rule, String v) {
        JsonNode out;
        switch (rule.type()) {
            case BOOLEAN -> {
                if (!v.equalsIgnoreCase("true") && !v.equalsIgnoreCase("false")) {
                    throw invalid("Parameter " + name + " must be true or false");
                }
                return JsonNodeFactory.instance.booleanNode(Boolean.parseBoolean(v));
            }
            case INTEGER -> {
                if (!INTEGER.matcher(v).matches()) throw invalid("Parameter " + name + " must be a whole number");
                out = JsonNodeFactory.instance.numberNode(new java.math.BigInteger(v));
            }
            case NUMBER -> {
                try {
                    out = JsonNodeFactory.instance.numberNode(new BigDecimal(v));
                } catch (NumberFormatException e) {
                    throw invalid("Parameter " + name + " must be a number");
                }
            }
            default -> {
                return JsonNodeFactory.instance.textNode(v);
            }
        }
        BigDecimal number = out.decimalValue();
        if ((rule.minimum() != null && number.compareTo(rule.minimum()) < 0)
                || (rule.maximum() != null && number.compareTo(rule.maximum()) > 0)) {
            throw invalid("Parameter " + name + " is out of range");
        }
        return out;
    }

    private static ConnectorException invalid(String message) {
        return new ConnectorException(HttpStatus.BAD_REQUEST.value(), "invalidParams", message);
    }
}
