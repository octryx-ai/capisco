package ai.octryx.capisco.workflow.service;

import org.junit.jupiter.api.Test;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import static org.junit.jupiter.api.Assertions.*;

class ValidationNodeSourceTest {
    private final ValidationNodeService service = new ValidationNodeService();

    /** Four-eyes close relies on a path check: an input carrying the path as its name must not answer for it. */
    @Test void anInputKeyNeverAnswersForADottedPath() {
        var config = Map.<String, Object>of("validationRules", List.of(Map.of("field", "nextState.data.0.under_review",
                "ruleType", "pattern", "value", "^true$", "message", "Not under review.")));
        var variables = new HashMap<String, Object>();
        variables.put("nextState.data.0.under_review", "true");
        variables.put("nextState", Map.of("data", List.of(Map.of("under_review", false))));
        assertEquals(1, service.evaluate(config, variables).get("invalidCount"), "the forged key must not pass");
        variables.put("nextState", Map.of("data", List.of(Map.of("under_review", true))));
        assertEquals(0, service.evaluate(config, variables).get("invalidCount"), "the real path still passes");
        variables.remove("nextState");
        assertEquals(1, service.evaluate(config, variables).get("invalidCount"), "no result, no pass");
        var placeholder = Map.<String, Object>of("validationRules", List.of(Map.of("field", "${nextState.data.0.under_review}",
                "ruleType", "required", "message", "Missing.")));
        assertEquals(1, service.evaluate(placeholder, Map.of("${nextState.data.0.under_review}", "x")).get("invalidCount"));
    }

    @Test void unrelatedEmptyDataCannotBypassTheExplicitEnvelopeCheck() {
        var input = Map.of("data", List.of());
        var variables = new HashMap<String, Object>(input);
        variables.put("input", input);
        var result = service.evaluate(config(), variables);
        assertEquals(true, result.get("success"));
        assertEquals(1, result.get("invalidCount"));
        assertEquals(List.of("A source event is required."), result.get("messages"));
        assertFalse(result.containsKey("valid"));
        assertFalse(result.containsKey("invalid"));
    }

    @Test void explicitSourceUsesItsOwnFieldsAndDoesNotCopyTheEvent() {
        var result = service.evaluate(config(), Map.of("data", List.of(),
                "input", Map.of("adviceEventId", "event-17", "privateField", "not-an-output")));
        assertEquals(true, result.get("success"));
        assertEquals(1, result.get("validCount"));
        assertEquals(0, result.get("invalidCount"));
        assertFalse(result.toString().contains("not-an-output"));
    }

    @Test void missingOrScalarSourceIsAnErrorRatherThanAnEmptySuccessfulCheck() {
        for (var variables : List.of(Map.<String, Object>of(), Map.<String, Object>of("input", "wrong-shape"))) {
            var result = service.evaluate(config(), variables);
            assertEquals(false, result.get("success"));
            assertTrue(result.containsKey("error"));
        }
    }

    @Test void existingPatternCheckCanEnforceExactStatusValuesWithoutAnotherValidator() {
        var config = new HashMap<>(config());
        config.put("validationRules", List.of(Map.of("field", "order_status", "ruleType", "pattern",
                "value", "^(open|pending|closed)$", "message", "Invalid status.")));
        for (String status : List.of("open", "pending", "closed", "Open", "OPEN", "", "unknown", " open")) {
            var result = service.evaluate(config, Map.of("data", List.of(), "input", Map.of("order_status", status)));
            assertEquals(List.of("open", "pending", "closed").contains(status) ? 0 : 1,
                    result.get("invalidCount"), status);
        }
        assertEquals(1, service.evaluate(config, Map.of("input", Map.of())).get("invalidCount"));
    }

    /** A check that cannot be made fails: a missing value, a value that is no number, a broken rule. */
    @Test void rangeAndLengthFailClosed() {
        var config = new HashMap<>(config());
        config.put("validationRules", List.of(Map.of("field", "employee", "ruleType", "range", "value", "1,1000",
                "message", "Only staff.")));
        assertEquals(1, service.evaluate(config, Map.of("input", Map.of())).get("invalidCount"), "missing value");
        assertEquals(1, service.evaluate(config, Map.of("input", Map.of("employee", "x"))).get("invalidCount"), "no number");
        assertEquals(1, service.evaluate(config, Map.of("input", Map.of("employee", 0))).get("invalidCount"), "out of range");
        assertEquals(0, service.evaluate(config, Map.of("input", Map.of("employee", 7))).get("invalidCount"), "in range");
        assertEquals(0, service.evaluate(config, Map.of("input", Map.of("employee", " 7 "))).get("invalidCount"), "number as text");
        var broken = new HashMap<>(config());
        broken.put("validationRules", List.of(Map.of("field", "employee", "ruleType", "range", "value", "1", "message", "x"),
                Map.of("field", "note", "ruleType", "length", "value", "a,b", "message", "y"),
                Map.of("field", "note", "ruleType", "pattern", "value", "([", "message", "z")));
        assertEquals(1, service.evaluate(broken, Map.of("input", Map.of("employee", 5, "note", "ok"))).get("invalidCount"),
                "a broken rule is no pass");
        var length = new HashMap<>(config());
        length.put("validationRules", List.of(Map.of("field", "note", "ruleType", "length", "value", "0,10", "message", "Too long.")));
        assertEquals(0, service.evaluate(length, Map.of("input", Map.of())).get("invalidCount"), "an optional text may be missing");
    }

    private static Map<String, Object> config() {
        return Map.of("source", "${input}", "outputValid", false, "outputInvalid", false,
                "validationRules", List.of(Map.of("field", "adviceEventId", "ruleType", "required",
                        "message", "A source event is required.")));
    }
}
