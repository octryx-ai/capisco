package ai.octryx.capisco.workflow;

import ai.octryx.capisco.workflow.model.WorkflowExecution;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Method;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** The execution log is JSONB, which allows no null bytes, so values are sanitised before writing. */
class WorkflowExecutionSanitizeTest {

    /** Text with a real control character - without a literal in the source. */
    private static String withControlCharacters(String links, int code, String right) {
        return links + ((char) code) + right;
    }

    private void sanitize(WorkflowExecution e) throws Exception {
        Method m = WorkflowExecution.class.getDeclaredMethod("sanitizeLog");
        m.setAccessible(true);
        m.invoke(e);
    }

    @Test
    @DisplayName("Control characters are removed before saving - nested ones too")
    void removesControlCharacters() throws Exception {
        WorkflowExecution e = new WorkflowExecution();
        Map<String, Object> profile = new HashMap<>();
        profile.put("binary", withControlCharacters("Head", 0, "Rest"));
        Map<String, Object> input = new HashMap<>();
        input.put("profile", profile);
        input.put("list", new ArrayList<>(List.of(withControlCharacters("a", 1, "b"))));
        input.put("number", 42);
        e.setInputData(input);
        Map<String, Object> step = new HashMap<>();
        step.put("message", withControlCharacters("Step", 5, "done"));
        e.setExecutionPath(new ArrayList<>(List.of(step)));

        sanitize(e);

        @SuppressWarnings("unchecked")
        Map<String, Object> clean = (Map<String, Object>) e.getInputData().get("profile");
        assertEquals("HeadRest", clean.get("binary"), "nested values have to be clean too");
        @SuppressWarnings("unchecked")
        List<Object> list = (List<Object>) e.getInputData().get("list");
        assertEquals("ab", list.get(0), "in lists as well");
        assertEquals(42, e.getInputData().get("number"), "other types stay unchanged");
        assertEquals("Stepdone", e.getExecutionPath().get(0).get("message"));
    }

    @Test
    @DisplayName("Line breaks and tabs are preserved")
    void keepsReadableCharacters() throws Exception {
        WorkflowExecution e = new WorkflowExecution();
        Map<String, Object> input = new HashMap<>();
        input.put("text", "Line1" + ((char) 10) + "Line2" + ((char) 9) + "End");
        e.setInputData(input);
        sanitize(e);
        assertEquals("Line1" + ((char) 10) + "Line2" + ((char) 9) + "End",
                e.getInputData().get("text"));
    }

    @Test
    @DisplayName("A cycle in the variables does not make the sanitising overflow")
    void toleratesACycle() throws Exception {
        // Real runs nest 'input' inside 'loopResults' copies, which forms a cycle.
        Map<String, Object> variables = new HashMap<>();
        Map<String, Object> input = new HashMap<>();
        input.put("action", "escalate");
        variables.put("input", input);
        List<Object> iterations = new ArrayList<>();
        iterations.add(variables);
        variables.put("loopResults", iterations);
        input.put("back", variables);

        WorkflowExecution e = new WorkflowExecution();
        e.setInputData(variables);

        assertDoesNotThrow(() -> sanitize(e), "must not run into a stack overflow");
        assertNotNull(e.getInputData().get("input"));
    }
}
