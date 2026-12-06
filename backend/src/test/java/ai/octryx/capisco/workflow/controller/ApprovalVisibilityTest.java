package ai.octryx.capisco.workflow.controller;

import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.tenant.TenantContextService;
import ai.octryx.capisco.tenant.TenantRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.service.ApprovalMembership;
import ai.octryx.capisco.workflow.service.ApprovalService;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/**
 * Approvals of runs that carry no tenant-scoped data are for approvers of the workflow's workspace, also without a
 * tenant of their own; a run held to tenants and an unrestricted run of a multi-tenant installation stay tenant-checked.
 */
class ApprovalVisibilityTest {

    private static final long WEST = 1L, EAST = 2L;
    private final List<Tenant> tenants = new ArrayList<>();
    private final Map<String, WorkflowApproval> approvals = new LinkedHashMap<>();
    private User signedIn;
    private WorkflowApprovalController controller;

    @BeforeEach
    void setUp() {
        var jdbc = new JdbcTemplate(new DriverManagerDataSource("jdbc:h2:mem:approvals" + UUID.randomUUID()
                + ";MODE=PostgreSQL;DATABASE_TO_LOWER=TRUE;DB_CLOSE_DELAY=-1", "sa", ""));
        jdbc.execute("CREATE TABLE workflows (id BIGINT PRIMARY KEY, workspace_id BIGINT)");
        jdbc.execute("CREATE TABLE workspace_owners (workspace_id BIGINT, username VARCHAR(255))");
        jdbc.execute("CREATE TABLE workspace_builders (workspace_id BIGINT, username VARCHAR(255))");
        jdbc.execute("CREATE TABLE workspace_applications (workspace_id BIGINT, application_id BIGINT)");
        jdbc.update("INSERT INTO workflows VALUES (7, 10), (8, NULL)");
        jdbc.update("INSERT INTO workspace_applications VALUES (10, 100)");
        var applications = new ApplicationService(null, null, null, null, null) {
            @Override
            public List<Map<String, Object>> getApplicationsForRoles(Set<String> roles) {
                return roles.contains("OPERATOR") ? List.of(Map.of("id", 100L)) : List.of();
            }
        };
        var membership = new ApprovalMembership(new WorkspaceOwnership(jdbc), new WorkspaceAccess(jdbc), applications, jdbc);
        ApprovalService service = new ApprovalService(null, null, null, null) {
            @Override
            public Optional<WorkflowApproval> getApproval(String id) {
                return Optional.ofNullable(approvals.get(id));
            }

            @Override
            public List<WorkflowApproval> getPendingApprovals(String tenantId) {
                return List.copyOf(approvals.values());
            }
        };
        controller = new WorkflowApprovalController(service, context());
        controller.setMembership(membership);
        add("by-admin", 7L, "ALL", "[]", "[\"APPROVER\"]");
        add("no-tenant", 7L, "SUBTREE", "[]", "[\"APPROVER\"]");
        add("west", 7L, "SUBTREE", "[" + WEST + "]", "[\"APPROVER\"]");
        add("global", 8L, "ALL", "[]", null);
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private void add(String id, long workflow, String kind, String ids, String roles) {
        var a = new WorkflowApproval(id, workflow, 1, "node", "default", "admin");
        a.setContextData("{\"context\":{\"visibleTenantScope\":\"" + kind + "\",\"visibleTenantIds\":" + ids + "}}");
        a.setRequiredRoles(roles);
        approvals.put(id, a);
    }

    private List<String> visible() {
        return controller.getPendingApprovals().getBody().stream().map(WorkflowApproval::getApprovalId).sorted().toList();
    }

    @Test
    void aSingleTenantInstallShowsApprovalsToApproversOfTheWorkspaceWithoutTenant() {
        signIn("approver", null, "USER", "APPROVER", "OPERATOR");
        assertEquals(List.of("by-admin", "no-tenant"), visible());
        assertEquals(200, controller.getApproval("by-admin").getStatusCode().value());
        assertThrows(AccessDeniedException.class, () -> controller.getApproval("west"), "tenant-scoped data stays closed");
        assertThrows(AccessDeniedException.class, () -> controller.getApproval("global"), "Global needs a named role");
    }

    @Test
    void theApproverRoleAndTheWorkspaceAreBothNeeded() {
        signIn("operator", null, "USER", "OPERATOR");
        assertEquals(List.of(), visible(), "no approver role");
        signIn("outsider", null, "USER", "APPROVER");
        assertEquals(List.of(), visible(), "not in the workspace");
        assertThrows(AccessDeniedException.class, () -> controller.approve("by-admin", Map.of(), auth()));
    }

    @Test
    void aMultiTenantInstallKeepsUnrestrictedRunsForWhoReachesAllTenants() {
        tenants.add(tenant(WEST));
        tenants.add(tenant(EAST));
        signIn("west.approver", WEST, "USER", "APPROVER", "OPERATOR");
        assertEquals(List.of("no-tenant", "west"), visible(), "no tenant data, or the approver's own tenant");
        signIn("east.approver", EAST, "USER", "APPROVER", "OPERATOR");
        assertEquals(List.of("no-tenant"), visible());
        signIn("all", null, "USER", "ALL_TENANTS");
        assertEquals(List.of("by-admin", "global", "no-tenant", "west"), visible());
    }

    private UsernamePasswordAuthenticationToken auth() {
        return (UsernamePasswordAuthenticationToken) SecurityContextHolder.getContext().getAuthentication();
    }

    private void signIn(String username, Long tenant, String... roles) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "n/a",
                Arrays.stream(roles).map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList()));
        User u = new User();
        u.setUsername(username);
        u.setActive(true);
        u.setRoles(new HashSet<>(Arrays.asList(roles)));
        u.setGroups(new HashSet<>());
        if (tenant != null) u.setAssignedTenant(tenants.stream().filter(t -> t.getId().equals(tenant)).findFirst().orElseThrow());
        signedIn = u;
    }

    private static Tenant tenant(long id) {
        Tenant t = new Tenant("t" + id, null);
        t.setId(id);
        t.setExternalKey(String.valueOf(id));
        return t;
    }

    private TenantContextService context() {
        UserRepository users = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByUsername", "findWithGroupsByUsername" ->
                            signedIn != null && signedIn.getUsername().equals(a[0]) ? Optional.of(signedIn) : Optional.empty();
                    default -> fallback(m.getReturnType());
                });
        TenantRepository repo = (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{TenantRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findAll" -> List.copyOf(tenants);
                    case "count" -> (long) tenants.size();
                    default -> fallback(m.getReturnType());
                });
        return new TenantContextService(users, repo);
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        return null;
    }
}
