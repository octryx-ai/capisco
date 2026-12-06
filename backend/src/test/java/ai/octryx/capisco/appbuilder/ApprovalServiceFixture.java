package ai.octryx.capisco.appbuilder;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval;
import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval.Status;
import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import ai.octryx.capisco.appbuilder.repository.AppBuilderActionApprovalRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageVersionRepository;
import ai.octryx.capisco.appbuilder.service.ActionApprovalService;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.appbuilder.service.ApprovalActionExecutor;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.atomic.AtomicLong;
import java.util.stream.Collectors;

import static org.junit.jupiter.api.Assertions.*;

/** Approval fixtures: lean repository proxies and a recording executor stub. */
abstract class ApprovalServiceFixture {

    static final long PAGE_ID = 42L;

    static final String LAYOUT =
            """
{"version":1,"containers":[{"id":"c1","components":[{"id":"comp1","type":"aggrid",
  "properties":{"actionButtons":"[{\\"id\\":\\"btn-escalate\\",\
  \\"label\\":\\"Mark as urgent\\",\\"actionType\\":\\"http\\",\
  \\"httpUrl\\":\\"/api/hello\\",\\"requiresApproval\\":true,\
  \\"approverRole\\":\\"APPROVER\\"},{\\"id\\":\\"btn-no-role\\",\
  \\"label\\":\\"Without a role\\",\\"actionType\\":\\"http\\",\
  \\"httpUrl\\":\\"/api/hello\\",\\"requiresApproval\\":true},{\\"id\\":\\"btn-direct\\",\
  \\"label\\":\\"Direct\\",\\"actionType\\":\\"http\\",\\"httpUrl\\":\\"/api/hello\\"}]"}}]}]}
""";

    final List<AppBuilderActionApproval> approvals = new ArrayList<>();
    final AtomicLong ids = new AtomicLong(0);
    AppBuilderPage page;
    String layoutJson = LAYOUT;
    final List<AppBuilderPagePermission> pagePermissions = new ArrayList<>();

    /** Recording executor stub. */
    JsonNode executedButton;
    Map<String, Object> executedRow;
    RuntimeException executorFailure;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
        executedButton = null;
        executedRow = null;
        executorFailure = null;
    }

    User login(String username, Set<String> roles) {
        Collection<SimpleGrantedAuthority> authorities = roles.stream()
                .map(r -> new SimpleGrantedAuthority(r.startsWith("ROLE_") ? r : "ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));
        User u = new User();
        u.setUsername(username);
        u.setGroups(Set.of());
        return u;
    }

    ActionApprovalService service(User currentUser) {
        return service(currentUser, stubExecutor());
    }

    ActionApprovalService service(User currentUser, ApprovalActionExecutor executor) {
        if (page == null) {
            page = new AppBuilderPage();
            page.setId(PAGE_ID);
            page.setName("Test page");
            page.setActiveVersion(10);
        }
        // No application above the page here: this test is about approvals, and
        // an empty application store restricts nothing.
        AppBuilderPageAccessService access = new AppBuilderPageAccessService(
                pageRepo(), permRepo(), userRepo(currentUser),
                new ApplicationAccessService(applicationRepo()));
        return new ActionApprovalService(approvalRepo(), pageRepo(), verRepo(), access, executor);
    }

    /** Executor stub: records button and row, throws optionally. */
    ApprovalActionExecutor stubExecutor() {
        return new ApprovalActionExecutor(null, null, null, null, null) {
            @Override
            public Map<String, Object> execute(JsonNode button, Map<String, Object> row,
                                               Map<String, Object> inputs, Map<String, Object> workflowInput,
                                               Long pageId, PageValues page) {
                if (executorFailure != null) throw executorFailure;
                executedButton = button;
                executedRow = row;
                return Map.of("ok", true);
            }
        };
    }

    AppBuilderActionApprovalRepository approvalRepo() {
        return (AppBuilderActionApprovalRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderActionApprovalRepository.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "save": {
                            AppBuilderActionApproval a = (AppBuilderActionApproval) args[0];
                            if (a.getId() == null) {
                                a.setId(ids.incrementAndGet());
                                if (a.getRequestedAt() == null) a.setRequestedAt(java.time.LocalDateTime.now());
                                approvals.add(a);
                            }
                            return a;
                        }
                        case "findById": {
                            Long id = (Long) args[0];
                            return approvals.stream().filter(x -> id.equals(x.getId())).findFirst();
                        }
                        case "findByStatusOrderByRequestedAtDesc": {
                            Status s = (Status) args[0];
                            return approvals.stream().filter(x -> x.getStatus() == s).collect(Collectors.toList());
                        }
                        case "findTop100ByOrderByRequestedAtDesc":
                            return new ArrayList<>(approvals);
                        case "findByPageIdAndStatus": {
                            Long pid = (Long) args[0];
                            Status s = (Status) args[1];
                            return approvals.stream()
                                    .filter(x -> pid.equals(x.getPageId()) && x.getStatus() == s)
                                    .collect(Collectors.toList());
                        }
                        default:
                            return defaultFor(method.getReturnType());
                    }
                });
    }

    /** An empty application store: nothing above the page restricts anything. */
    ApplicationRepository applicationRepo() {
        return (ApplicationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApplicationRepository.class},
                (proxy, method, args) -> defaultFor(method.getReturnType()));
    }

    AppBuilderPageRepository pageRepo() {
        return (AppBuilderPageRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderPageRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName())) {
                        Long id = (Long) args[0];
                        return page != null && id.equals(page.getId()) ? Optional.of(page) : Optional.empty();
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    AppBuilderPageVersionRepository verRepo() {
        return (AppBuilderPageVersionRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderPageVersionRepository.class},
                (proxy, method, args) -> {
                    if ("findByPageIdAndVersion".equals(method.getName())
                            || "findFirstByPageIdOrderByVersionDesc".equals(method.getName())) {
                        AppBuilderPageVersion v = new AppBuilderPageVersion();
                        v.setPageId(PAGE_ID);
                        v.setVersion(10);
                        v.setLayoutJson(layoutJson);
                        return v;
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    AppBuilderPagePermissionRepository permRepo() {
        return (AppBuilderPagePermissionRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderPagePermissionRepository.class},
                (proxy, method, args) -> method.getName().startsWith("findByPageId")
                        ? new ArrayList<>(pagePermissions) : defaultFor(method.getReturnType()));
    }

    UserRepository userRepo(User currentUser) {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> {
                    if ("findByUsername".equals(method.getName())) {
                        String name = (String) args[0];
                        return currentUser != null && currentUser.getUsername().equals(name)
                                ? Optional.of(currentUser)
                                : Optional.empty();
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    static Object defaultFor(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        if (type == void.class) return null;
        return null;
    }
}
