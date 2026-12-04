package ai.octryx.capisco.script;

import ai.octryx.capisco.exception.RestExceptionHandler;
import ai.octryx.capisco.script.controller.ScriptController;
import ai.octryx.capisco.script.dto.ScriptRequest;
import ai.octryx.capisco.script.model.Script;
import ai.octryx.capisco.script.model.ScriptVersion;
import ai.octryx.capisco.script.service.ScriptService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.springframework.http.MediaType;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;

import java.util.HashMap;
import java.util.Map;
import java.util.Optional;

import static org.hamcrest.Matchers.containsString;
import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

/**
 * Scripts are JavaScript only: a name may carry no extension or ".js", nothing
 * that promises another language. Names stored before the rule still save.
 */
class ScriptNameRuleTest {

    @ParameterizedTest
    @ValueSource(strings = {"normalize", "normalize.js", "NORMALIZE.JS", "Fee rule v1.2", "copy (copy)", "a.b c"})
    @DisplayName("no extension or .js is a JavaScript name")
    void accepts(String name) {
        assertTrue(ScriptNameRule.isJavaScriptName(name));
        assertNull(ScriptNameRule.violation(name));
    }

    @ParameterizedTest
    @ValueSource(strings = {"test.py", "deploy.sh", "x.rb", "Rule.groovy", "data.json", "a.ts", "build.PY "})
    @DisplayName("any other extension is refused with a reason")
    void refuses(String name) {
        assertFalse(ScriptNameRule.isJavaScriptName(name));
        IllegalArgumentException e = assertThrows(IllegalArgumentException.class, () -> ScriptNameRule.check(name));
        assertTrue(e.getMessage().contains("JavaScript"), e.getMessage());
    }

    /** ScriptService without a database: scripts in a map, and a record of what was written. */
    static class StubScriptService extends ScriptService {
        final Map<Long, Script> scripts = new HashMap<>();
        int creates;
        int updates;

        @Override
        public Optional<Script> getScriptById(Long id) {
            return Optional.ofNullable(scripts.get(id));
        }

        @Override
        public Script createScript(ScriptRequest request) {
            creates++;
            return script(99L, request.getName());
        }

        @Override
        public Script updateScript(Script script) {
            updates++;
            return script;
        }

        @Override
        public ScriptVersion createScriptVersion(Long scriptId, String content, String comment) {
            ScriptVersion v = new ScriptVersion();
            v.setContent(content);
            return v;
        }
    }

    private MockMvc mvc;
    private StubScriptService scriptService;

    @BeforeEach
    void setUp() {
        scriptService = new StubScriptService();
        ScriptController controller = new ScriptController();
        ReflectionTestUtils.setField(controller, "scriptService", scriptService);
        mvc = MockMvcBuilders.standaloneSetup(controller)
                .setControllerAdvice(new RestExceptionHandler())
                .build();
    }

    @Test
    @DisplayName("POST /api/scripts with test.py answers 400 and says why, nothing is stored")
    void createRefusesPythonName() throws Exception {
        mvc.perform(post("/api/scripts").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"test.py\",\"language\":\"javascript\",\"content\":\"\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("'.py'")));
        assertEquals(0, scriptService.creates);
    }

    @Test
    @DisplayName("POST /api/scripts with a .js name is created")
    void createAcceptsJsName() throws Exception {
        mvc.perform(post("/api/scripts").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"normalize.js\",\"language\":\"javascript\",\"content\":\"\"}"))
                .andExpect(status().isCreated());
        assertEquals(1, scriptService.creates);
    }

    @Test
    @DisplayName("PUT renaming to run.sh answers 400")
    void renameRefusesShellName() throws Exception {
        scriptService.scripts.put(7L, script(7L, "run"));
        mvc.perform(put("/api/scripts/7").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"run.sh\"}"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message", containsString("JavaScript")));
        assertEquals(0, scriptService.updates);
        assertEquals("run", scriptService.scripts.get(7L).getName());
    }

    @Test
    @DisplayName("PUT saving content of an existing test.py keeps working")
    void legacyNameStillSaves() throws Exception {
        scriptService.scripts.put(9L, script(9L, "test.py"));
        mvc.perform(put("/api/scripts/9").contentType(MediaType.APPLICATION_JSON)
                        .content("{\"name\":\"test.py\",\"content\":\"output = 1;\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.name").value("test.py"));
        assertEquals(1, scriptService.updates);
    }

    private static Script script(Long id, String name) {
        Script s = new Script();
        s.setId(id);
        s.setName(name);
        s.setLanguage("javascript");
        return s;
    }
}
