package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.workflow.service.WorkflowService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.http.ResponseEntity;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;

/** The runtime workflow endpoints run as the signed-in caller, whatever the body or headers claim. */
class InternalWorkflowControllerTest {

    /** Records the context of the last run instead of executing anything. */
    private static final class RecordingWorkflowService extends WorkflowService {
        Map<String, Object> lastContext;

        RecordingWorkflowService() {
            super(null, null);
        }

        @Override
        public Map<String, Object> executeWorkflowByName(String workflowName, Map<String, Object> context) {
            lastContext = context;
            return Map.of("output", "ok");
        }
    }

    private final RecordingWorkflowService workflowService = new RecordingWorkflowService();
    private final InternalWorkflowController controller = new InternalWorkflowController();

    @BeforeEach
    void signIn() {
        ReflectionTestUtils.setField(controller, "workflowService", workflowService);
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(
                "alice", null, List.of(new SimpleGrantedAuthority("ROLE_USER"))));
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A body claiming another user and role cannot change who the workflow runs as or who executed it")
    @SuppressWarnings("unchecked")
    void bodyUserContextIsIgnored() {
        InternalWorkflowController.WorkflowExecutionRequest body = new InternalWorkflowController.WorkflowExecutionRequest();
        body.setUsername("admin");
        body.setUserRoles(List.of("ADMIN"));
        body.setInputData(Map.of("x", 1));
        MockHttpServletRequest request = new MockHttpServletRequest();
        request.addHeader("X-Internal-Token", "anything");

        ResponseEntity<Object> response = controller.executeWorkflowWithUser("flow", body, request);

        assertEquals("alice", workflowService.lastContext.get("username"));
        assertEquals(List.of("USER"), workflowService.lastContext.get("userRoles"));
        assertEquals(200, response.getStatusCode().value());
        assertEquals("alice", ((Map<String, Object>) response.getBody()).get("executedBy"));
    }

    @Test
    @DisplayName("A signed-in caller runs a workflow without any service token")
    @SuppressWarnings("unchecked")
    void signedInCallerNeedsNoToken() {
        ResponseEntity<Object> response = controller.executeInternalWorkflow("flow", Map.of("x", 1),
                new MockHttpServletRequest());

        assertEquals(200, response.getStatusCode().value());
        assertEquals("ok", ((Map<String, Object>) response.getBody()).get("data"));
    }
}
