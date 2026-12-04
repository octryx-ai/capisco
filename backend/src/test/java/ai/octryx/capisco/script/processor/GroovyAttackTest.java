package ai.octryx.capisco.script.processor;

import ai.octryx.capisco.script.config.ScriptSecurityConfig;
import ai.octryx.capisco.script.service.ScriptExecutionService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.io.TempDir;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.test.util.ReflectionTestUtils;

import java.nio.file.Files;
import java.nio.file.Path;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** The audited Groovy escapes (process, file, URL, reflection, AST transforms) never run: Groovy is not shipped. */
class GroovyAttackTest {

    private static final String KEY = "groovy.attack.secret";
    private static final String SECRET = "GROOVY-SECRET-7731";

    @TempDir
    Path dir;
    private Path marker;
    private Path secretFile;
    private ScriptExecutionService service;

    @BeforeEach
    void setUp() throws Exception {
        System.setProperty(KEY, SECRET);
        marker = dir.resolve("pwned");
        secretFile = Files.writeString(dir.resolve("environ"), SECRET);
        ScriptSecurityConfig config = new ScriptSecurityConfig();
        // An old configuration that still switches Groovy on.
        ScriptSecurityConfig.LanguageConfig groovy = new ScriptSecurityConfig.LanguageConfig();
        groovy.setEnabled(true);
        groovy.setTimeoutSeconds(20);
        config.getLanguages().put("groovy", groovy);
        ScriptSecurityConfig.LanguageConfig js = new ScriptSecurityConfig.LanguageConfig();
        js.setEnabled(true);
        config.getLanguages().put("javascript", js);
        JavaScriptProcessor javascript = new JavaScriptProcessor();
        ReflectionTestUtils.setField(javascript, "securityConfig", config);
        service = new ScriptExecutionService();
        ReflectionTestUtils.setField(service, "scriptProcessors", List.<ScriptProcessor>of(javascript));
        ReflectionTestUtils.setField(service, "securityConfig", config);
    }

    @AfterEach
    void tearDown() {
        System.clearProperty(KEY);
    }

    @ParameterizedTest
    @ValueSource(strings = {
        "@groovy.transform.ASTTest(value={ new ProcessBuilder('touch', '%MARKER%').start().waitFor() }) def x = 1",
        "new ProcessBuilder('touch', '%MARKER%').start().waitFor()",
        "'touch %MARKER%'.execute().waitFor()",
        "output.leak = java.nio.file.Files.readString(java.nio.file.Path.of('%SECRET_FILE%'))",
        "output.leak = new URL('file:%SECRET_FILE%').text",
        "output.leak = 'x'.class.forName('java.lang.System').getProperty('%KEY%')",
        "output.leak = Class.forName('java.lang.Sys' + 'tem').getProperty('%KEY%')",
        "String.metaClass.peek = { -> System.getProperty('%KEY%') }; output.leak = ''.peek()",
        "@Grab('org.apache.commons:commons-lang3:3.20.0') import java.util.List\noutput.leak = 'grabbed'",
        "output.leak = groovy.util.Eval.me(\"System.getProperty('%KEY%')\")",
        "output.leak = evaluate(\"System.getProperty('%KEY%')\")",
    })
    void groovyEscapeNeverRuns(String template) {
        String script = template.replace("%MARKER%", marker.toString())
                .replace("%SECRET_FILE%", secretFile.toString()).replace("%KEY%", KEY);
        Map<String, Object> r = service.executeScript(script, Map.of(), "groovy", true);
        assertFalse(Boolean.TRUE.equals(r.get("success")), "the escape ran: " + r);
        assertFalse(String.valueOf(r).contains(SECRET), "the secret leaked: " + r);
        assertFalse(String.valueOf(r).contains("grabbed"), "@Grab compiled: " + r);
        assertFalse(Files.exists(marker), "a process was started");
        assertTrue(String.valueOf(r.get("error")).contains("not available"), "no clear answer: " + r);
    }
}
