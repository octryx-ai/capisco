package ai.octryx.capisco.script.processor;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.Arrays;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Runaway scripts stop and free their thread; host, file and class access stay closed. */
class JavaScriptLimitsTest {

    private static final String SECRET = "JS-SECRET-4410";

    @TempDir
    Path dir;
    private JavaScriptProcessor javascript;
    private ScriptSecurityConfig.LanguageConfig language;

    @BeforeEach
    void setUp() {
        ScriptSecurityConfig config = new ScriptSecurityConfig();
        language = new ScriptSecurityConfig.LanguageConfig();
        language.setEnabled(true);
        language.setTimeoutSeconds(1);
        config.getLanguages().put("javascript", language);
        javascript = new JavaScriptProcessor();
        ReflectionTestUtils.setField(javascript, "securityConfig", config);
    }

    @Test
    void infiniteLoopStopsWithinTimeoutAndItsThreadEnds() throws Exception {
        long start = System.nanoTime();
        Map<String, Object> r = javascript.executeScript("while (true) {}", Map.of(), true);
        long ms = (System.nanoTime() - start) / 1_000_000;
        assertFalse(Boolean.TRUE.equals(r.get("success")), "result: " + r);
        assertTrue(ms < 5000, "took " + ms + " ms");
        long deadline = System.currentTimeMillis() + 3000;
        while (scriptStillRunning() && System.currentTimeMillis() < deadline) {
            Thread.sleep(50);
        }
        assertFalse(scriptStillRunning(), "the loop keeps running after the timeout");
    }

    @Test
    void runsDoNotLeaveThreadsBehind() throws Exception {
        javascript.executeScript("output.x = 1;", Map.of(), true);
        Thread.sleep(200);
        int before = Thread.activeCount();
        for (int i = 0; i < 20; i++) {
            javascript.executeScript("output.x = 1;", Map.of(), true);
        }
        Thread.sleep(500);
        // A bounded pool (8 threads) may fill up; one thread per run that never ends is the leak.
        assertTrue(Thread.activeCount() - before <= 10, "threads grew from " + before + " to " + Thread.activeCount());
    }

    @Test
    void statementLimitStopsLongLoops() {
        language.setTimeoutSeconds(30);
        language.setMaxStatements(10_000);
        long start = System.nanoTime();
        Map<String, Object> r = javascript.executeScript("var i = 0; while (true) { i++; }", Map.of(), true);
        assertFalse(Boolean.TRUE.equals(r.get("success")), "result: " + r);
        assertTrue((System.nanoTime() - start) / 1_000_000 < 10_000, "statement limit not applied");
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "output.leak = Java.type('java.lang.System').getenv('PATH');",
        "output.leak = Packages.java.lang.System.getenv('PATH');",
        "output.leak = java.lang.System.getenv('PATH');",
        "output.leak = load('%FILE%');",
        "output.leak = read('%FILE%');",
        "output.leak = Polyglot.eval('js', '1');",
        "output.leak = require('fs').readFileSync('%FILE%');",
        "output.leak = String(new java.io.File('%FILE%').exists());",
    })
    void hostAndFileAccessIsDenied(String template) throws Exception {
        Path file = Files.writeString(dir.resolve("secret.js"), "'" + SECRET + "'");
        language.setTimeoutSeconds(10);
        Map<String, Object> r = javascript.executeScript(template.replace("%FILE%", file.toString()), Map.of(), true);
        assertFalse(Boolean.TRUE.equals(r.get("success")), "the access succeeded: " + r);
        assertFalse(String.valueOf(r).contains(SECRET), "the file leaked: " + r);
    }

    @Test
    void ordinaryScriptStillRuns() {
        Map<String, Object> r = javascript.executeScript("output.sum = input.a + 1;", Map.of("a", 41), true);
        assertTrue(Boolean.TRUE.equals(r.get("success")), "result: " + r);
        assertEquals(42, ((Number) ((Map<?, ?>) r.get("output")).get("sum")).intValue());
    }

    private static boolean scriptStillRunning() {
        return Thread.getAllStackTraces().entrySet().stream().anyMatch(e -> e.getKey().isAlive()
                && Arrays.stream(e.getValue()).anyMatch(f -> f.getClassName().endsWith("JavaScriptProcessor")
                && f.getMethodName().equals("executeInContext")));
    }
}
