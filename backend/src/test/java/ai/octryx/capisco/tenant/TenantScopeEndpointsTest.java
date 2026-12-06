package ai.octryx.capisco.tenant;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.appbuilder.controller.AppBuilderNoteController;
import ai.octryx.capisco.appbuilder.model.AppBuilderNote;
import ai.octryx.capisco.appbuilder.repository.AppBuilderNoteRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import ai.octryx.capisco.workflow.controller.WorkflowApprovalController;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.service.ApprovalService;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Method;
import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.junit.jupiter.api.Assertions.assertTrue;

/**
 * The read paths around the page queries that a normal user could reach : monitors and run history
 * with every tenant's SQL and inputs, caller-chosen SQL and key/value access, approvals of other
 * tenants, notes by guessed key.
 */
class TenantScopeEndpointsTest {

    private static final long ROOT = 69L, WEST = 68L, EAST = 60L, WEST_SUB = 900L;
    private final List<Tenant> tree = List.of(tenant(ROOT, null), tenant(WEST, ROOT), tenant(EAST, ROOT),
            tenant(WEST_SUB, WEST));
    private User signedIn;

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    // ------------------------------------------------------------- ADMIN only

    private static final java.util.Set<String> BUILDER_SCOPED = java.util.Set.of("createDataset", "updateDataset",
            "createPage");

    /** Endpoints that hand out other tenants' data or run caller-chosen statements: ADMIN only. */
    @Test
    @DisplayName("Monitors, run history, node test, KV/queue, dataset changes and page creation are ADMIN-only")
    void adminOnlyEndpoints() throws Exception {
        String base = "ai.octryx.capisco.";
        Map<String, List<String>> adminOnly = Map.of(
                base + "querymonitor.controller.QueryMonitorController", List.of("*"),
                base + "workflow.controller.WorkflowMonitorController", List.of("*"),
                base + "workflow.controller.WorkflowJobController", List.of("*"),
                base + "workflow.controller.WorkflowExecutionController", List.of("*"),
                base + "workflow.controller.WorkflowEventController", List.of("*"),
                base + "workflow.controller.WorkflowNodeTestController", List.of("*"),
                base + "datamanagement.datasource.controller.KeyValueController", List.of("*"),
                base + "datamanagement.datasource.controller.QueueController", List.of("*"),
                base + "datamanagement.dataset.controller.DatasetController",
                        List.of("createDataset", "updateDataset", "updateColumnStatus", "createMetric"),
                base + "appbuilder.controller.AppBuilderPageController", List.of("createPage"));
        List<String> open = new ArrayList<>();
        for (var entry : adminOnly.entrySet()) {
            Class<?> type = Class.forName(entry.getKey());
            PreAuthorize onClass = type.getAnnotation(PreAuthorize.class);
            for (Method m : type.getDeclaredMethods()) {
                if (!java.lang.reflect.Modifier.isPublic(m.getModifiers()) || !isEndpoint(m)) continue;
                if (!entry.getValue().contains("*") && !entry.getValue().contains(m.getName())) continue;
                PreAuthorize rule = m.getAnnotation(PreAuthorize.class) != null ? m.getAnnotation(PreAuthorize.class) : onClass;
                String value = rule == null ? "" : rule.value().replace(" ", "");
                // Workspace members build datasets and pages, but only in their workspaces (checked in the service).
                boolean builderScoped = BUILDER_SCOPED.contains(m.getName()) && value.equals(WorkspaceAccess.MAY_BUILD.replace(" ", ""));
                if (rule == null || !(value.equals("hasRole('ADMIN')") || builderScoped)) {
                    open.add(type.getSimpleName() + "." + m.getName() + " -> " + (rule == null ? "none" : rule.value()));
                }
            }
        }
        assertEquals(List.of(), open);
    }

    private static boolean isEndpoint(Method m) {
        for (var a : m.getAnnotations()) {
            if (a.annotationType().getSimpleName().endsWith("Mapping")) return true;
        }
        return false;
    }

    // ---------------------------------------------------------------- notes

    @Test
    @DisplayName("Notes carry the writer's tenant; a sub-tenant user never sees the parent's or untagged notes")
    void notesAreTenantScoped() {
        List<AppBuilderNote> store = new ArrayList<>(List.of(note(1L, WEST), note(2L, WEST_SUB), note(3L, null),
                note(4L, EAST)));
        AppBuilderNoteController notes = new AppBuilderNoteController(noteRepo(store), context());

        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertEquals(List.of(2L), ids(notes.list("Event Id", "1").getBody()));
        assertEquals(404, notes.delete(1L, auth()).getStatusCode().value(),
                "a note outside the scope is not found - and not deleted");

        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(List.of(1L, 2L), ids(notes.list("Event Id", "1").getBody()));
        notes.create(Map.of("key", "Event Id", "value", "1", "text", "new"), auth());
        assertEquals(WEST, store.get(store.size() - 1).getTenantId(), "a new note belongs to the writer's tenant");

        signIn("jdoe", Set.of("ADMIN"), null);
        assertEquals(5, notes.list("Event Id", "1").getBody().size(), "ADMIN sees all");
    }

    // ------------------------------------------------------------- approvals

    @Test
    @DisplayName("A workflow approval is visible/decidable only within the run's tenants - parent yes, child/sibling no")
    void approvalsAreTenantScoped() {
        WorkflowApproval ofChild = approval("a-child", List.of(WEST_SUB));
        WorkflowApproval ofParent = approval("a-parent", List.of(WEST, WEST_SUB));
        WorkflowApproval ofAdmin = new WorkflowApproval();
        ofAdmin.setApprovalId("a-admin");
        ofAdmin.setContextData("{\"context\":{\"visibleTenantScope\":\"ALL\",\"visibleTenantIds\":[]}}");
        Map<String, WorkflowApproval> byId = Map.of("a-child", ofChild, "a-parent", ofParent, "a-admin", ofAdmin);
        ApprovalService approvals = new ApprovalService(null, null, null, null) {
            @Override
            public Optional<WorkflowApproval> getApproval(String id) {
                return Optional.ofNullable(byId.get(id));
            }

            @Override
            public List<WorkflowApproval> getPendingApprovals(String tenantId) {
                return List.of(ofChild, ofParent, ofAdmin);
            }
        };
        WorkflowApprovalController controller = new WorkflowApprovalController(approvals, context());

        signIn("west.analyst", Set.of("USER"), WEST);
        assertEquals(List.of("a-child", "a-parent"), approvalIds(controller.getPendingApprovals().getBody()));
        assertEquals(200, controller.getApproval("a-child").getStatusCode().value());

        signIn("west_sub.analyst", Set.of("USER"), WEST_SUB);
        assertEquals(List.of("a-child"), approvalIds(controller.getPendingApprovals().getBody()));
        assertThrows(AccessDeniedException.class, () -> controller.getApproval("a-parent"));
        assertThrows(AccessDeniedException.class, () -> controller.approve("a-parent", Map.of(), auth()));

        signIn("east.analyst", Set.of("USER"), EAST);
        assertEquals(List.of(), approvalIds(controller.getPendingApprovals().getBody()));
    }

    // ---------------------------------------------------------------- helpers

    private static List<String> approvalIds(List<WorkflowApproval> list) {
        return list.stream().map(WorkflowApproval::getApprovalId).sorted().toList();
    }

    private static WorkflowApproval approval(String id, List<Long> scope) {
        WorkflowApproval a = new WorkflowApproval();
        a.setApprovalId(id);
        a.setContextData("{\"context\":{\"visibleTenantScope\":\"SUBTREE\",\"visibleTenantIds\":" + scope + "}}");
        return a;
    }

    private static AppBuilderNote note(Long id, Long tenant) {
        AppBuilderNote n = new AppBuilderNote();
        n.setId(id);
        n.setEntityKey("Event Id");
        n.setEntityValue("1");
        n.setText("t");
        n.setAuthor("someone");
        n.setTenantId(tenant);
        return n;
    }

    private static List<Long> ids(List<AppBuilderNote> notes) {
        return notes.stream().map(AppBuilderNote::getId).sorted().toList();
    }

    private AppBuilderNoteRepository noteRepo(List<AppBuilderNote> store) {
        return (AppBuilderNoteRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{AppBuilderNoteRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByCreatedAtDesc" ->
                            store.stream().filter(n -> !n.isDeleted()).toList();
                    case "findById" -> store.stream().filter(n -> n.getId() != null && n.getId().equals(a[0])).findFirst();
                    case "save" -> {
                        AppBuilderNote n = (AppBuilderNote) a[0];
                        if (n.getId() == null) {
                            n.setId((long) store.size() + 1);
                            store.add(n);
                        }
                        yield n;
                    }
                    default -> fallback(m.getReturnType());
                });
    }

    private UsernamePasswordAuthenticationToken auth() {
        return (UsernamePasswordAuthenticationToken) SecurityContextHolder.getContext().getAuthentication();
    }

    private TenantContextService context() {
        UserRepository users = (UserRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findByUsername", "findWithGroupsByUsername" ->
                            signedIn != null && signedIn.getUsername().equals(a[0]) ? Optional.of(signedIn) : Optional.empty();
                    default -> fallback(m.getReturnType());
                });
        TenantRepository tenants = (TenantRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{TenantRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findAll" -> List.copyOf(tree);
                    default -> fallback(m.getReturnType());
                });
        return new TenantContextService(users, tenants);
    }

    private void signIn(String username, Set<String> roles, Long assigned) {
        SecurityContextHolder.getContext().setAuthentication(new UsernamePasswordAuthenticationToken(username, "n/a",
                roles.stream().map(r -> new SimpleGrantedAuthority("ROLE_" + r)).toList()));
        User u = new User();
        u.setUsername(username);
        u.setActive(true);
        u.setRoles(new HashSet<>(roles));
        u.setGroups(new HashSet<>());
        if (assigned != null) {
            u.setAssignedTenant(tree.stream().filter(t -> t.getId().equals(assigned)).findFirst().orElseThrow());
        }
        signedIn = u;
    }

    private static Tenant tenant(long id, Long parent) {
        Tenant t = new Tenant("t" + id, parent);
        t.setId(id);
        t.setExternalKey(String.valueOf(id));
        return t;
    }

    private static Object fallback(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
