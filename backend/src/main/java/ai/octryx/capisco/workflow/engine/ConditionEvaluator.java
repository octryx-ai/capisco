package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.script.service.ScriptExecutionService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.getNestedValue;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.interpolate;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toDouble;

/** Evaluates boolean conditions as JavaScript, with a simple comparison fallback. */
final class ConditionEvaluator {

    private static final Logger logger = LoggerFactory.getLogger(ConditionEvaluator.class);
    private static final String[][] OPERATORS =
            {{"==", "eq"}, {"!=", "ne"}, {">=", "ge"}, {"<=", "le"}, {">", "gt"}, {"<", "lt"}};

    private final ScriptExecutionService scriptExecutionService;

    ConditionEvaluator(ScriptExecutionService scriptExecutionService) {
        this.scriptExecutionService = scriptExecutionService;
    }

    /** Variables can be referenced directly ({@code amount > 100}) or via {@code ${path}}. */
    boolean evaluate(String condition, Map<String, Object> vars) {
        if (condition == null || condition.isBlank()) {
            return false;
        }
        String expr = interpolate(condition, vars);
        String script = "var __r; with(input) { __r = (" + expr + "); } output.result = (__r === true || __r === 'true');";
        try {
            Map<String, Object> result = scriptExecutionService.executeScript(script, vars, "javascript", true);
            if (Boolean.TRUE.equals(result.get("success")) && result.get("output") instanceof Map) {
                return Boolean.TRUE.equals(((Map<?, ?>) result.get("output")).get("result"));
            }
        } catch (Exception e) {
            logger.debug("JS condition evaluation failed for '{}': {}", condition, e.getMessage());
        }
        return evaluateBasic(expr, vars);
    }

    private static boolean evaluateBasic(String expr, Map<String, Object> vars) {
        for (String[] op : OPERATORS) {
            int idx = expr.indexOf(op[0]);
            if (idx > 0) {
                Object left = resolveOperand(expr.substring(0, idx).trim(), vars);
                Object right = resolveOperand(expr.substring(idx + op[0].length()).trim(), vars);
                return compare(left, right, op[1]);
            }
        }
        Object value = resolveOperand(expr.trim(), vars);
        return Boolean.TRUE.equals(value) || "true".equalsIgnoreCase(String.valueOf(value));
    }

    private static Object resolveOperand(String token, Map<String, Object> vars) {
        if (token.length() >= 2 && ((token.startsWith("'") && token.endsWith("'"))
                || (token.startsWith("\"") && token.endsWith("\"")))) {
            return token.substring(1, token.length() - 1);
        }
        if (token.matches("^-?\\d+(\\.\\d+)?$")) {
            return Double.parseDouble(token);
        }
        if ("true".equalsIgnoreCase(token) || "false".equalsIgnoreCase(token)) {
            return Boolean.parseBoolean(token);
        }
        return getNestedValue(vars, token);
    }

    private static boolean compare(Object left, Object right, String op) {
        if (left instanceof Number || right instanceof Number) {
            double l = toDouble(left);
            double r = toDouble(right);
            return switch (op) {
                case "eq" -> l == r;
                case "ne" -> l != r;
                case "gt" -> l > r;
                case "lt" -> l < r;
                case "ge" -> l >= r;
                case "le" -> l <= r;
                default -> false;
            };
        }
        String l = String.valueOf(left);
        String r = String.valueOf(right);
        return switch (op) {
            case "eq" -> l.equals(r);
            case "ne" -> !l.equals(r);
            case "gt" -> l.compareTo(r) > 0;
            case "lt" -> l.compareTo(r) < 0;
            case "ge" -> l.compareTo(r) >= 0;
            case "le" -> l.compareTo(r) <= 0;
            default -> false;
        };
    }
}
