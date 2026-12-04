package ai.octryx.capisco.workflow;

import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Method;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertDoesNotThrow;
import static org.junit.jupiter.api.Assertions.assertThrows;

/** The execution kind decides the tenant separation, so it must never be undetermined. */
class ExecutionKindTest {

    @Test
    @DisplayName("An existing flow without an entry counts as a user flow")
    void withoutAnEntryItIsAUserWorkflow() {
        Workflow w = new Workflow();
        w.setExecutionKind(null);
        assertEquals(Workflow.ExecutionKind.USER, w.getExecutionKind());
    }

    @Test
    @DisplayName("A new flow is a user flow")
    void aNewWorkflowIsAUserWorkflow() {
        assertEquals(Workflow.ExecutionKind.USER, new Workflow().getExecutionKind());
    }

    @AfterEach
    void clearingTheContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    @DisplayName("A business user cannot trigger a system run")
    void aBusinessUserMayNotStartASystemRun() {
        logIn("USER");
        assertThrows(AccessDeniedException.class, () -> check(systemRun()));
    }

    @Test
    @DisplayName("Not even an ADMIN can trigger a system run")
    void notEvenAdmin() {
        // A system run sees all tenants; that needs its own role, not rank.
        logIn("ADMIN");
        assertThrows(AccessDeniedException.class, () -> check(systemRun()));
    }

    @Test
    @DisplayName("With the SYSTEM role the system run is allowed")
    void allowedWithTheSystemRole() {
        logIn(WorkflowService.ROLE_SYSTEM);
        assertDoesNotThrow(() -> check(systemRun()));
    }

    @Test
    @DisplayName("Without a logged-in caller - schedule, queue - it runs")
    void allowedWithoutACaller() {
        SecurityContextHolder.clearContext();
        assertDoesNotThrow(() -> check(systemRun()));
    }

    @Test
    @DisplayName("A user flow stays open to the business user")
    void aUserWorkflowStaysOpen() {
        logIn("USER");
        assertDoesNotThrow(() -> check(new Workflow()));
    }

    private static Workflow systemRun() {
        Workflow w = new Workflow();
        w.setName("Nightly run");
        w.setExecutionKind(Workflow.ExecutionKind.SYSTEM);
        return w;
    }

    private static void logIn(String role) {
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("reviewer_user", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_" + role))));
    }

    /** The guard is package-private, so it is reached by reflection. */
    private static void check(Workflow w) throws Exception {
        Class<?> guard = Class.forName("ai.octryx.capisco.workflow.service.WorkflowStartGuard");
        Method m = guard.getDeclaredMethod("checkTrigger", Workflow.class);
        m.setAccessible(true);
        try {
            m.invoke(null, w);
        } catch (java.lang.reflect.InvocationTargetException e) {
            if (e.getCause() instanceof RuntimeException r) throw r;
            throw e;
        }
    }
}
