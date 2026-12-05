package ai.octryx.capisco.workflow.engine;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Conditions run as JavaScript with the variables in scope; a broken condition fails instead of guessing. */
class ConditionEvaluatorTest {

    private final ConditionEvaluator conditions =
            new ConditionEvaluator(new WorkflowExecutionFixture.SandboxedScriptExecutionService());

    private static Map<String, Object> vars() {
        Map<String, Object> order = Map.of("data", List.of(Map.of("status", "approved", "amount", new BigDecimal("250.50"))));
        Map<String, Object> vars = new HashMap<>(Map.of("amount", 150, "approved", true, "load_order", order));
        vars.put("input", Map.of("region", "EU"));
        return vars;
    }

    @Test
    @DisplayName("Bare variable names are in scope")
    void bareNames() {
        assertTrue(conditions.evaluate("amount > 100", vars()));
        assertFalse(conditions.evaluate("amount > 200", vars()));
    }

    @Test
    @DisplayName("Nested paths with array indexes and decimals resolve")
    void nestedPaths() {
        assertTrue(conditions.evaluate("load_order.data[0].status === 'approved'", vars()));
        assertFalse(conditions.evaluate("load_order.data[0].status === 'proposed'", vars()));
        assertTrue(conditions.evaluate("load_order.data[0].amount > 250", vars()));
    }

    @Test
    @DisplayName("A && b === 'x' is false when b differs (the fallback used to split at == and answer true)")
    void andWithComparisonIsNotGuessed() {
        assertFalse(conditions.evaluate("approved && load_order.data[0].status === 'proposed'", vars()));
        assertTrue(conditions.evaluate("approved && load_order.data[0].status === 'approved'", vars()));
    }

    @Test
    @DisplayName("Mixed && and || follow JavaScript precedence")
    void andOrMix() {
        assertTrue(conditions.evaluate("amount < 100 || approved && amount > 100", vars()));
        assertFalse(conditions.evaluate("(amount < 100 || approved) && amount > 200", vars()));
    }

    @Test
    @DisplayName("input.x reads the trigger input, and falls back to the variables")
    void inputPrefix() {
        assertTrue(conditions.evaluate("input.region === 'EU'", vars()));
        assertTrue(conditions.evaluate("input.load_order.data.length === 1", vars()));
    }

    @Test
    @DisplayName("Placeholders become literals, quoted or bare")
    void placeholders() {
        assertTrue(conditions.evaluate("'${input.region}' == 'EU'", vars()));
        assertTrue(conditions.evaluate("${input.region} == 'EU'", vars()));
        assertTrue(conditions.evaluate("${amount} >= 150", vars()));
        assertEquals("\"a\\\"b\" == 1", ConditionEvaluator.toLiterals("${x} == 1", Map.of("x", "a\"b")));
    }

    @Test
    @DisplayName("A list position reads as [0] in JavaScript and as .0 inside a placeholder, as in approval texts")
    void listPositionInBothForms() {
        assertTrue(conditions.evaluate("load_order.data[0].status === 'approved'", vars()));
        assertTrue(conditions.evaluate("${load_order.data.0.status} === 'approved'", vars()));
        assertTrue(conditions.evaluate("'${load_order.data.0.status}' === 'approved'", vars()));
    }

    @Test
    @DisplayName("An unknown name or a syntax error fails with a clear message")
    void brokenConditionFails() {
        IllegalStateException unknown = assertThrows(IllegalStateException.class,
                () -> conditions.evaluate("missing_var > 1", vars()));
        assertTrue(unknown.getMessage().contains("missing_var > 1"), unknown.getMessage());
        assertThrows(IllegalStateException.class, () -> conditions.evaluate("amount >>> = 1 &&", vars()));
    }
}
