package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnershipTestDb;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** A button runs only a workflow of its page's workspace or a Global workflow assigned to it. */
class WorkflowRunScopeTest {

    private OwnershipTestDb db;
    private WorkflowRunScope scope;
    private long alpha;
    private long beta;
    private long alphaPage;
    private final Map<Long, Workflow> stored = new HashMap<>();
    private final List<Long> visibleApps = new ArrayList<>();

    @BeforeEach
    void setUp() {
        db = new OwnershipTestDb();
        alpha = db.workspace("alpha");
        beta = db.workspace("beta");
        long app = db.application("Sales", alpha);
        alphaPage = db.page(app, "{}");
        visibleApps.add(app);
        WorkflowRepository repo = (WorkflowRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{WorkflowRepository.class}, (p, m, a) -> switch (m.getName()) {
                    case "findById" -> Optional.ofNullable(stored.get((Long) a[0]));
                    case "toString" -> "WorkflowRepositoryFake";
                    default -> throw new UnsupportedOperationException(m.getName());
                });
        AppBuilderPageAccessService pages = new AppBuilderPageAccessService(null, null, null, null) {
            @Override public boolean can(Long pageId, Permission permission) { return true; }
            @Override public Set<String> currentRoles() { return Set.of("USER"); }
        };
        ApplicationService applications = new ApplicationService(null, null, null, null, null) {
            @Override public List<Map<String, Object>> getApplicationsForRoles(Set<String> roles) {
                return visibleApps.stream().map(id -> Map.<String, Object>of("id", id)).toList();
            }
        };
        scope = new WorkflowRunScope(repo, db.ownership, db.access, pages, applications, db.jdbc);
        OwnershipTestDb.signIn("ulla", "USER");
    }

    @AfterEach
    void signOut() {
        SecurityContextHolder.clearContext();
    }

    private Workflow workflow(String name, Long workspace) {
        Workflow w = new Workflow();
        w.setId(db.workflow(name, workspace, "[]"));
        w.setName(name);
        w.setWorkspaceId(workspace);
        stored.put(w.getId(), w);
        return w;
    }

    @Test
    @DisplayName("A Global workflow not assigned to the page's workspace does not run; once assigned it does")
    void unassignedGlobalWorkflowIsRefused() {
        Workflow shared = workflow("Send mail", null);

        WorkspaceAccessDenied refused = assertThrows(WorkspaceAccessDenied.class,
                () -> scope.requireRunnable(shared, alphaPage));
        assertTrue(refused.getMessage().contains("nor a Global workflow assigned to it"), refused.getMessage());
        assertThrows(WorkspaceAccessDenied.class, () -> scope.byName("Send mail", alphaPage));

        db.ownership.assign(OwnedKind.WORKFLOW, String.valueOf(shared.getId()), alpha, "admin");
        assertDoesNotThrow(() -> scope.requireRunnable(shared, alphaPage));
        assertEquals(shared.getId(), scope.byName("send mail", alphaPage).getId(), "names match regardless of case");
    }

    @Test
    @DisplayName("Another workspace's workflow does not run from this page, even by id")
    void otherWorkspacesWorkflowIsRefused() {
        Workflow foreign = workflow("Close case", beta);
        assertThrows(WorkspaceAccessDenied.class, () -> scope.requireRunnable(foreign, alphaPage));
        assertThrows(WorkspaceAccessDenied.class, () -> scope.requireRunnable(foreign, null),
                "without a page the user must see the workflow's workspace");
    }

    @Test
    @DisplayName("A name both workspaces use means the page workspace's own workflow")
    void sameNameResolvesInsideThePageWorkspace() {
        workflow("Approve", beta);
        Workflow own = workflow("Approve", alpha);
        assertEquals(own.getId(), scope.byName("Approve", alphaPage).getId());
    }
}
