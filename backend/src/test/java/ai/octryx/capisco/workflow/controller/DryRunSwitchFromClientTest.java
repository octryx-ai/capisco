package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.dto.WorkflowDTO;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertFalse;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Only the ADMIN test endpoints may switch a run into dry run; runtime endpoints drop every "_" control key. */
class DryRunSwitchFromClientTest {

    /** Records the input of the last run instead of executing anything. */
    private static final class RecordingWorkflowService extends WorkflowService {
        Map<String, Object> lastInput;

        RecordingWorkflowService() {
            super(null, null);
        }

        @Override
        public WorkflowDTO runtimeView(Long id) {
            WorkflowDTO workflow = new WorkflowDTO();
            workflow.setName("orders");
            workflow.setActive(true);
            return workflow;
        }

        @Override
        public Map<String, Object> testWorkflow(Long workflowId, Map<String, Object> inputData) {
            lastInput = inputData;
            return Map.of("success", true);
        }

        @Override
        public Map<String, Object> executeWorkflowByName(String workflowName, Map<String, Object> context) {
            lastInput = context;
            return Map.of("output", "ok");
        }
    }

    private static final Map<String, Object> ATTACK =
            Map.of("_dryRun", true, "_lastError", "forged", "id", "other-tenant-row");

    private final RecordingWorkflowService workflowService = new RecordingWorkflowService();

    @BeforeEach
    void signIn() {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "alice", null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A USER posting _dryRun to /execute gets a normal run without control keys")
    void executeDropsControlKeys() {
        WorkflowController controller = new WorkflowController(workflowService, null);

        controller.executeWorkflow(7L, ATTACK, null);

        assertControlKeysDropped(workflowService.lastInput);
    }

    @Test
    @DisplayName("The runtime endpoints for buttons and forms drop control keys, flattened and nested")
    @SuppressWarnings("unchecked")
    void internalEndpointsDropControlKeys() {
        InternalWorkflowController controller = new InternalWorkflowController();
        ReflectionTestUtils.setField(controller, "workflowService", workflowService);

        controller.executeInternalWorkflow("orders", ATTACK, new MockHttpServletRequest());
        assertControlKeysDropped(workflowService.lastInput);
        assertControlKeysDropped((Map<String, Object>) workflowService.lastInput.get("input"));

        InternalWorkflowController.WorkflowExecutionRequest body = new InternalWorkflowController.WorkflowExecutionRequest();
        body.setUsername("alice");
        body.setUserRoles(List.of("USER"));
        body.setInputData(ATTACK);
        controller.executeWorkflowWithUser("orders", body, new MockHttpServletRequest());
        assertControlKeysDropped(workflowService.lastInput);
    }

    @Test
    @DisplayName("The ADMIN test endpoint still passes the dry-run switch on")
    void adminTestKeepsDryRun() {
        WorkflowController controller = new WorkflowController(workflowService, null);

        controller.testWorkflow(7L, ATTACK);

        assertEquals(true, workflowService.lastInput.get("_dryRun"));
    }

    private static void assertControlKeysDropped(Map<String, Object> input) {
        assertFalse(input.containsKey("_dryRun"), "dry-run switch reached the engine: " + input);
        assertFalse(input.containsKey("_lastError"), "error marker reached the engine: " + input);
        assertTrue(input.containsKey("id"), "ordinary input must stay: " + input);
    }
}
