package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.Workflow;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** allowedRoles on the start node are enforced before any node runs. */
class WorkflowStartRolesTest {

    private static Workflow flow() {
        Workflow w = new Workflow();
        w.setName("Read items");
        return w;
    }

    private static List<Map<String, Object>> nodes(Object allowedRoles) {
        Map<String, Object> data = new HashMap<>();
        data.put("label", "start");
        data.put("isPublic", false);
        if (allowedRoles != null) data.put("allowedRoles", allowedRoles);
        return List.of(Map.of("id", "start", "type", "startNode", "data", data),
                Map.of("id", "answer", "type", "responseNode", "data", Map.of()));
    }

    private static Map<String, Object> user(String name, String... roles) {
        Map<String, Object> c = new HashMap<>();
        c.put("username", name);
        c.put("userRoles", List.of(roles));
        return c;
    }

    @Test
    @DisplayName("A user without any of the start roles is refused with a translatable key")
    void userWithoutRoleIsRefused() {
        var e = assertThrows(WorkflowStartDeniedException.class,
                () -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("ADMIN")), user("anna", "USER")));
        assertEquals("workflow.startRoleDenied", e.body().get("error"));
    }

    @Test
    @DisplayName("One matching role suffices; ROLE_ prefix and case do not matter")
    void matchingRoleRuns() {
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("ADMIN")), user("alice", "ADMIN", "USER")));
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("ROLE_admin")), user("alice", "ADMIN")));
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("Reviewer", "ADMIN")), user("r", "ROLE_REVIEWER")));
    }

    @Test
    @DisplayName("Empty or missing allowedRoles keep the old behaviour: every user may start")
    void emptyMeansEveryone() {
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of()), user("anna", "USER")));
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(null), user("anna", "USER")));
    }

    @Test
    @DisplayName("A run without a signed-in user (timer, queue) is not a user start and keeps running")
    void systemRunKeepsRunning() {
        assertDoesNotThrow(() -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("ADMIN")), user("system")));
    }

    @Test
    @DisplayName("A signed-in user without roles is refused")
    void userWithoutRolesIsRefused() {
        assertThrows(WorkflowStartDeniedException.class,
                () -> WorkflowStartGuard.checkStartRoles(flow(), nodes(List.of("ADMIN")), user("anna")));
    }
}
