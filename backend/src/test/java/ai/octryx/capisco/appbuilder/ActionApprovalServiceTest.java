package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval.Status;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.ActionApprovalService;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantScopeSnapshot;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.security.access.AccessDeniedException;

import java.lang.reflect.Proxy;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Four-eyes matrix of the action approvals, with lean repository proxies and a recording executor stub. The layout
 * holds actionButtons as a JSON string in the properties, exactly the production shape.
 */
class ActionApprovalServiceTest extends ApprovalServiceFixture {

    @Test
    @DisplayName("Creating a request stores PENDING with the role and the payload from the layout")
    void createStoresPending() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate",
                List.of(Map.of("orderid", 7)), Map.of("reason", "follow_up"), Map.of(), Map.of());

        assertEquals(Status.PENDING, a.getStatus());
        assertEquals("requester", a.getRequestedBy());
        assertEquals("APPROVER", a.getApproverRole());
        assertEquals("Mark as urgent", a.getButtonLabel());
        assertTrue(a.getPayloadJson().contains("\"orderid\":7"));
    }

    @Test
    @DisplayName("A request for a button without requiresApproval is rejected")
    void createRejectsDirectButton() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        assertThrows(IllegalArgumentException.class,
                () -> svc.create(PAGE_ID, "comp1", "btn-direct", List.of(), Map.of(), Map.of(), Map.of()));
        assertThrows(IllegalArgumentException.class,
                () -> svc.create(PAGE_ID, "comp1", "does-not-exist", List.of(), Map.of(), Map.of(), Map.of()));
    }

    @Test
    @DisplayName("Four eyes: the requester cannot approve their own request - not even as ADMIN")
    void requesterCannotSelfApprove() {
        ActionApprovalService svc = service(login("requester", Set.of("USER", "APPROVER", "ADMIN")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        assertThrows(AccessDeniedException.class, () -> svc.approve(a.getId(), null));
        assertThrows(AccessDeniedException.class, () -> svc.reject(a.getId(), null));
        assertNull(executedButton, "nothing may have been executed");
    }

    @Test
    @DisplayName("A second user without the required role may not decide")
    void secondUserNeedsRole() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService other = service(login("colleague", Set.of("USER")));
        assertThrows(AccessDeniedException.class, () -> other.approve(a.getId(), null));
        assertThrows(AccessDeniedException.class, () -> other.reject(a.getId(), null));
    }

    @Test
    @DisplayName("A second user WITH the role executes the action on approval (config read fresh from the layout)")
    void approverExecutes() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(Map.of("orderid", 9)), Map.of(), Map.of(), Map.of());

        ActionApprovalService approver = service(login("reviewer_user", Set.of("USER", "APPROVER")));
        Map<String, Object> out = approver.approve(a.getId(), "ok");

        assertEquals("EXECUTED", out.get("status"));
        assertEquals("reviewer_user", out.get("decidedBy"));
        assertNotNull(executedButton);
        assertEquals("/api/hello", executedButton.path("httpUrl").asText());
        assertEquals(9, executedRow.get("orderid"));
    }

    @Test
    @DisplayName("Without a configured approverRole any second user may decide")
    void noRoleMeansAnySecondUser() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-no-role", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService other = service(login("colleague", Set.of("USER")));
        assertEquals("EXECUTED", other.approve(a.getId(), null).get("status"));
    }

    @Test
    @DisplayName("An ADMIN (a different user) may always decide")
    void adminMayDecide() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService admin = service(login("boss", Set.of("ADMIN")));
        assertEquals("EXECUTED", admin.approve(a.getId(), null).get("status"));
    }

    @Test
    @DisplayName("Requests that have already been decided cannot be decided again")
    void decidedIsFinal() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService approver = service(login("reviewer_user", Set.of("APPROVER")));
        approver.reject(a.getId(), "no");
        assertThrows(IllegalStateException.class, () -> approver.approve(a.getId(), null));
    }

    @Test
    @DisplayName("An error during execution leads to status FAILED with the error text")
    void executionFailureIsRecorded() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        executorFailure = new RuntimeException("Target not reachable");
        ActionApprovalService approver = service(login("reviewer_user", Set.of("APPROVER")));
        Map<String, Object> out = approver.approve(a.getId(), null);

        assertEquals("FAILED", out.get("status"));
        assertTrue(String.valueOf(out.get("resultJson")).contains("Target not reachable"));
    }

    @Test
    @DisplayName("A rejection sets REJECTED and executes nothing")
    void rejectDoesNotExecute() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService approver = service(login("reviewer_user", Set.of("APPROVER")));
        Map<String, Object> out = approver.reject(a.getId(), "implausible");

        assertEquals("REJECTED", out.get("status"));
        assertEquals("implausible", out.get("decisionComment"));
        assertNull(executedButton);
    }

    @Test
    @DisplayName("Withdrawal: only the requester, and only while the request is open")
    void cancelRules() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService other = service(login("colleague", Set.of("USER")));
        assertThrows(AccessDeniedException.class, () -> other.cancel(a.getId()));

        ActionApprovalService requester = service(login("requester", Set.of("USER")));
        assertEquals("CANCELLED", requester.cancel(a.getId()).get("status"));
        assertThrows(IllegalStateException.class, () -> requester.cancel(a.getId()));
    }

    @Test
    @DisplayName("When the role changes in the layout, the CURRENT role counts, not the snapshot taken at request time")
    void freshConfigWins() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        var a = svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());
        assertEquals("APPROVER", a.getApproverRole());

        // The layout changes the role to SUPERVISOR
        layoutJson = LAYOUT.replace("APPROVER", "SUPERVISOR");

        ActionApprovalService approver = service(login("reviewer_user", Set.of("APPROVER")));
        assertThrows(AccessDeniedException.class, () -> approver.approve(a.getId(), null));

        ActionApprovalService supervisor = service(login("supervisor_user", Set.of("SUPERVISOR", "APPROVER")));
        assertEquals("EXECUTED", supervisor.approve(a.getId(), null).get("status"));
    }

    @Test
    @DisplayName("Queue: the approver sees what they can decide, the requester their own, uninvolved users nothing")
    void queueVisibility() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        assertEquals(1, service(login("reviewer_user", Set.of("APPROVER"))).queue(null).size());
        assertEquals(1, service(login("requester", Set.of("USER"))).queue(null).size());
        assertTrue((Boolean) service(login("requester", Set.of("USER"))).queue(null).get(0).get("own"));
        assertFalse((Boolean) service(login("requester", Set.of("USER"))).queue(null).get(0).get("canDecide"));
        assertEquals(0, service(login("colleague", Set.of("USER"))).queue(null).size(),
                "a USER without the role does not see other people's role-bound requests");
        assertEquals(1, service(login("boss", Set.of("ADMIN"))).queue(null).size());
    }

    @Test
    @DisplayName("pendingCounts counts the open requests per button")
    void pendingCounts() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());
        svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());
        svc.create(PAGE_ID, "comp1", "btn-no-role", List.of(), Map.of(), Map.of(), Map.of());

        Map<String, Long> counts = svc.pendingCounts(PAGE_ID);
        assertEquals(2L, counts.get("btn-escalate"));
        assertEquals(1L, counts.get("btn-no-role"));
    }

    @Test
    @DisplayName("pendingCounts needs VIEW on the page: a user without it gets 403, not the counts")
    void pendingCountsNeedView() {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());
        pagePermissions.add(AppBuilderPagePermission.forRole(PAGE_ID, "AUDITOR", Permission.VIEW));

        ActionApprovalService outsider = service(login("outsider", Set.of("USER")));
        assertThrows(AccessDeniedException.class, () -> outsider.pendingCounts(PAGE_ID));
        assertEquals(1L, service(login("auditor", Set.of("AUDITOR"))).pendingCounts(PAGE_ID).get("btn-escalate"));
    }

    @Test
    @DisplayName("pendingCounts of a tenant user count only requests of people within that user's tenants")
    void pendingCountsKeepTenantScope() throws Exception {
        ActionApprovalService svc = service(login("requester", Set.of("USER")));
        svc.create(PAGE_ID, "comp1", "btn-escalate", List.of(), Map.of(), Map.of(), Map.of());

        ActionApprovalService other = service(login("tenant_viewer", Set.of("USER")));
        Map<String, Long> requesterTenant = Map.of("requester", 2L);
        var method = ActionApprovalService.class.getDeclaredMethod("setTenantScope",
                TenantContextService.class, UserRepository.class);
        method.setAccessible(true);
        method.invoke(other, tenantsSeeing(Set.of(1L)), usersIn(requesterTenant));
        assertTrue(other.pendingCounts(PAGE_ID).isEmpty(), "a request from tenant 2 is not counted for tenant 1");
        method.invoke(other, tenantsSeeing(Set.of(1L, 2L)), usersIn(requesterTenant));
        assertEquals(1L, other.pendingCounts(PAGE_ID).get("btn-escalate"));
    }

    private static TenantContextService tenantsSeeing(Set<Long> visible) {
        return new TenantContextService(null, null) {
            @Override
            public boolean restrictedCaller() {
                return true;
            }

            @Override
            public Optional<Set<Long>> visibleTenantIds() {
                return Optional.of(visible);
            }

            @Override
            public TenantScopeSnapshot scopeOf(User user) {
                return TenantScopeSnapshot.of(Set.of(Long.valueOf(user.getEmail())));
            }
        };
    }

    /** Stored users whose e-mail field carries their tenant id, read back by {@link #tenantsSeeing}. */
    private UserRepository usersIn(Map<String, Long> tenantOf) {
        return (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(), new Class<?>[]{UserRepository.class},
                (proxy, m, args) -> {
                    if (!"findByUsername".equals(m.getName()) || !tenantOf.containsKey((String) args[0])) {
                        return defaultFor(m.getReturnType());
                    }
                    User u = new User();
                    u.setUsername((String) args[0]);
                    u.setEmail(String.valueOf(tenantOf.get((String) args[0])));
                    return Optional.of(u);
                });
    }
}
