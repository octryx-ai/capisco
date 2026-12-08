package ai.octryx.capisco.workflow.controller;

import org.junit.jupiter.api.Test;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** A run started by name answers its response node under data, as before, and under response like a run by id. */
class InternalWorkflowRequestsTest {

    @Test
    void theResponseNodeAnswerIsPassedOn() {
        Map<String, Object> answer = Map.of("message", "Incident opened for payment");
        Map<String, Object> out = InternalWorkflowRequests.successResponse(
                Map.of("success", true, "response", answer, "output", Map.of("x", 1)), "e1", "Open incident", 5);
        assertEquals(answer, out.get("data"));
        assertEquals(answer, out.get("response"));
        Map<String, Object> plain = InternalWorkflowRequests.successResponse(
                Map.of("success", true, "output", Map.of("x", 1)), "e2", "Plain", 5);
        assertEquals(Map.of("x", 1), plain.get("data"));
        assertFalse(plain.containsKey("response"));
    }
}
