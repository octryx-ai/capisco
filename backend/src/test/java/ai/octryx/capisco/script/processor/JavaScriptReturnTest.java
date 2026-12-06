package ai.octryx.capisco.script.processor;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** A script reads the run's variables under {@code input} and answers by {@code return} or by setting {@code output}. */
class JavaScriptReturnTest {

    private JavaScriptProcessor javascript;

    @BeforeEach
    void setUp() {
        ScriptSecurityConfig config = new ScriptSecurityConfig();
        var language = new ScriptSecurityConfig.LanguageConfig();
        language.setEnabled(true);
        language.setTimeoutSeconds(5);
        config.getLanguages().put("javascript", language);
        javascript = new JavaScriptProcessor();
        ReflectionTestUtils.setField(javascript, "securityConfig", config);
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> output(String script) {
        var r = javascript.executeScript(script, Map.of("amount", 120.5, "order", Map.of("id", "A-1")), true);
        assertEquals(true, r.get("success"), String.valueOf(r));
        return (Map<String, Object>) r.get("output");
    }

    @Test
    void aReturnedObjectIsTheOutput() {
        assertEquals(Map.of("total", 241, "id", "A-1"),
                output("if (input.amount > 100) { return { total: input.amount * 2, id: input.order.id }; }\nreturn {};"));
    }

    @Test
    void aReturnedValueIsTheResult() {
        assertEquals(Map.of("result", "A-1"), output("return input.order.id;"));
        assertEquals(Map.of("result", List.of(1, 2)), output("return [1, 2];"));
    }

    @Test
    void settingOutputStillWorksAsBefore() {
        assertEquals(Map.of("x", 1), output("output.x = 1;"));
        assertEquals(Map.of("y", 2), output("var output = { y: 2 };"));
        assertEquals(Map.of("z", 3), output("output = { z: 3 };"));
    }
}
