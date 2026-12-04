package ai.octryx.capisco.script.processor;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Reflection escapes must not leak a secret system property, while harmless scripts keep running. */
class ScriptSandboxEscapeTest {

    private static final String SECRET_KEY = "sandbox.reflection.secret";
    private static final String SECRET_VALUE = "TOP-SECRET-VALUE-42";

    private JavaScriptProcessor javascript;

    @BeforeEach
    void setUp() {
        System.setProperty(SECRET_KEY, SECRET_VALUE);

        ScriptSecurityConfig config = new ScriptSecurityConfig();
        config.getLanguages().put("javascript", language());

        javascript = new JavaScriptProcessor();
        ReflectionTestUtils.setField(javascript, "securityConfig", config);
    }

    @AfterEach
    void tearDown() {
        System.clearProperty(SECRET_KEY);
    }

    private ScriptSecurityConfig.LanguageConfig language() {
        ScriptSecurityConfig.LanguageConfig c = new ScriptSecurityConfig.LanguageConfig();
        c.setEnabled(true);
        // Generous so a hung engine fails the build without flaking under load.
        c.setTimeoutSeconds(60);
        return c;
    }

    /** true when the result carries the secret anywhere. */
    private boolean carriesSecret(Map<String, Object> result) {
        return String.valueOf(result).contains(SECRET_VALUE);
    }

    // ------------------------------------------------------------ JavaScript

    @Test
    @DisplayName("JavaScript: reflection over java.lang.Class fails and leaks nothing")
    void javascriptReflectionEscapeIsBlocked() {
        String s = "var c = Java.type('java.lang.Class').forName('java.lang.System');"
                + "output.leak = c.getMethod('getProperty', Java.type('java.lang.String'))"
                + ".invoke(null, '" + SECRET_KEY + "');";
        Map<String, Object> r = javascript.executeScript(s, Map.of(), true);
        assertFalse(Boolean.TRUE.equals(r.get("success")), "the escape must not succeed: " + r);
        assertFalse(carriesSecret(r), "The secret leaked: " + r);
    }

    @Test
    @DisplayName("JavaScript: getClass() on a host object fails")
    void javascriptGetClassBlocked() {
        Map<String, Object> r = javascript.executeScript(
                "output.leak = input.getClass().getName();", Map.of("a", 1), true);
        // The class name appearing in an error message is not a leak.
        assertFalse(Boolean.TRUE.equals(r.get("success")), "getClass() succeeded: " + r);
        @SuppressWarnings("unchecked")
        Map<String, Object> out = r.get("output") instanceof Map ? (Map<String, Object>) r.get("output") : Map.of();
        assertFalse(out.containsKey("leak"), "getClass() returned a value: " + r);
    }

    @Test
    @DisplayName("JavaScript: a harmless script (input/output/console) keeps running")
    void harmlessJavascriptRuns() {
        Map<String, Object> r = javascript.executeScript(
                "console.log('hello'); output.doubled = input.data * 2;", Map.of("data", 21), true);
        assertTrue(Boolean.TRUE.equals(r.get("success")), "result: " + r);
        @SuppressWarnings("unchecked")
        Map<String, Object> out = (Map<String, Object>) r.get("output");
        assertEquals(42, ((Number) out.get("doubled")).intValue());
    }
}
