package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.script.service.ScriptExecutionService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;

import java.math.BigDecimal;
import java.util.Map;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.getNestedValue;

/**
 * Evaluates boolean conditions as JavaScript with every variable in scope ({@code amount > 100}).
 * A condition that cannot be evaluated throws, so the node fails instead of guessing a branch.
 */
final class ConditionEvaluator {

    private static final Pattern QUOTED_PLACEHOLDER = Pattern.compile("(['\"])\\$\\{([^}]+)}\\1");
    private static final Pattern PLACEHOLDER = Pattern.compile("\\$\\{([^}]+)}");
    private static final ObjectMapper JSON = new ObjectMapper();

    /** Inside the condition {@code input.x} reads the trigger input first and then any variable. */
    private static final String SCOPE = "var __scope = Object.assign({}, input);"
            + " __scope.input = Object.assign({}, input, (input.input && typeof input.input === 'object') ? input.input : {});";

    private final ScriptExecutionService scriptExecutionService;

    ConditionEvaluator(ScriptExecutionService scriptExecutionService) {
        this.scriptExecutionService = scriptExecutionService;
    }

    /** Variables are referenced by name or as {@code ${path}}, which becomes a literal of its value. */
    boolean evaluate(String condition, Map<String, Object> vars) {
        if (condition == null || condition.isBlank()) {
            return false;
        }
        String expr = toLiterals(condition, vars);
        String script = SCOPE + " var __r; with (__scope) { __r = (" + expr + "\n); }"
                + " output.result = (__r === true || __r === 'true');";
        Map<String, Object> result = scriptExecutionService.executeScript(script, vars, "javascript", true);
        if (Boolean.TRUE.equals(result.get("success")) && result.get("output") instanceof Map<?, ?> output) {
            return Boolean.TRUE.equals(output.get("result"));
        }
        throw new IllegalStateException("Condition '" + condition + "' could not be evaluated: "
                + result.getOrDefault("error", "no result"));
    }

    /** {@code '${x}'} becomes a string literal, a bare {@code ${x}} a JSON literal (number, text, null). */
    static String toLiterals(String condition, Map<String, Object> vars) {
        Matcher quoted = QUOTED_PLACEHOLDER.matcher(condition);
        StringBuilder sb = new StringBuilder();
        while (quoted.find()) {
            Object value = getNestedValue(vars, quoted.group(2).trim());
            quoted.appendReplacement(sb, Matcher.quoteReplacement(json(value != null ? String.valueOf(value) : "")));
        }
        quoted.appendTail(sb);
        Matcher bare = PLACEHOLDER.matcher(sb.toString());
        StringBuilder out = new StringBuilder();
        while (bare.find()) {
            bare.appendReplacement(out, Matcher.quoteReplacement(literal(getNestedValue(vars, bare.group(1).trim()))));
        }
        bare.appendTail(out);
        return out.toString();
    }

    private static String literal(Object value) {
        if (value == null) {
            return "null";
        }
        if (value instanceof BigDecimal decimal) {
            return decimal.toPlainString();
        }
        if (value instanceof Number || value instanceof Boolean) {
            return String.valueOf(value);
        }
        if (value instanceof Map<?, ?> || value instanceof Iterable<?>) {
            try {
                return JSON.writeValueAsString(value);
            } catch (JsonProcessingException e) {
                return json(String.valueOf(value));
            }
        }
        return json(String.valueOf(value));
    }

    private static String json(String text) {
        try {
            return JSON.writeValueAsString(text);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException("Text could not be quoted", e);
        }
    }
}
