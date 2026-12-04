package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPagePermissionRepository;
import ai.octryx.capisco.appbuilder.repository.AppBuilderPageRepository;
import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** Lean repository proxies and SecurityContext users for the page permission tests (Mockito is not available). */
abstract class PageAccessFixture {

    static final long PAGE_ID = 42L;

    final List<AppBuilderPagePermission> permissions = new ArrayList<>();
    final List<Application> applications = new ArrayList<>();
    AppBuilderPage page;

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    static ai.octryx.capisco.tenant.TenantContextService tenants(boolean restricted) {
        return new ai.octryx.capisco.tenant.TenantContextService(null, null) {
            @Override public boolean restrictedCaller() { return restricted; }
        };
    }

    AppBuilderPage page(String owner) {
        return pageWithId(PAGE_ID, owner);
    }

    AppBuilderPage pageWithId(Long id, String owner) {
        AppBuilderPage p = new AppBuilderPage();
        p.setId(id);
        p.setName("Page " + id);
        p.setOwner(owner);
        if (id != null && id == PAGE_ID) {
            this.page = p;
        }
        return p;
    }

    AppBuilderPage pageInApplication(Long id, String owner, Long applicationId) {
        AppBuilderPage p = pageWithId(id, owner);
        p.setApplicationId(applicationId);
        return p;
    }

    /** Puts the user into the SecurityContext and returns their group ids. */
    User user(String username, Set<String> roles, Set<Long> groupIds) {
        Collection<SimpleGrantedAuthority> authorities = roles.stream()
                .map(r -> new SimpleGrantedAuthority(r.startsWith("ROLE_") ? r : "ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));

        User u = new User();
        u.setUsername(username);
        Set<Group> groups = new HashSet<>();
        for (Long gid : groupIds) {
            Group g = new Group();
            g.setId(gid);
            groups.add(g);
        }
        u.setGroups(groups);
        return u;
    }

    AppBuilderPageAccessService service(User currentUser) {
        return new AppBuilderPageAccessService(pageRepo(), permRepo(), userRepo(currentUser),
                new ApplicationAccessService(applicationRepo()));
    }

    /** The applications the test has set up, as a store the access service can read. */
    ApplicationRepository applicationRepo() {
        return (ApplicationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApplicationRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findAll", "findAllByOrderBySortOrderAscNameAsc",
                         "findByActiveTrueOrderBySortOrderAscNameAsc" -> List.copyOf(applications);
                    case "findById" -> applications.stream()
                            .filter(a -> a.getId().equals(args[0])).findFirst();
                    default -> defaultFor(method.getReturnType());
                });
    }

    /** An application the given roles may see (no roles = everybody). */
    Application application(Long id, String... roles) {
        Application a = new Application();
        a.setId(id);
        a.setName("Application " + id);
        a.setActive(true);
        a.setRoles(new HashSet<>(Arrays.asList(roles)));
        applications.add(a);
        return a;
    }

    @SuppressWarnings("unchecked")
    AppBuilderPageRepository pageRepo() {
        return (AppBuilderPageRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderPageRepository.class},
                (proxy, method, args) -> {
                    if ("findById".equals(method.getName())) {
                        Long id = (Long) args[0];
                        if (page != null && id.equals(page.getId())) return Optional.of(page);
                        return Optional.empty();
                    }
                    return defaultFor(method.getReturnType());
                });
    }

    AppBuilderPagePermissionRepository permRepo() {
        return (AppBuilderPagePermissionRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{AppBuilderPagePermissionRepository.class},
                (proxy, method, args) -> {
                    switch (method.getName()) {
                        case "findByPageId": {
                            Long id = (Long) args[0];
                            return permissions.stream()
                                    .filter(p -> id.equals(p.getPageId()))
                                    .collect(Collectors.toList());
                        }
                        case "findByPageIdIn": {
                            Collection<Long> ids = (Collection<Long>) args[0];
                            return permissions.stream()
                                    .filter(p -> ids.contains(p.getPageId()))
                                    .collect(Collectors.toList());
                        }
                        case "findByPageIdAndPermission": {
                            Long id = (Long) args[0];
                            Permission perm = (Permission) args[1];
                            return permissions.stream()
                                    .filter(p -> id.equals(p.getPageId()) && p.getPermission() == perm)
                                    .collect(Collectors.toList());
                        }
                        default:
                            return defaultFor(method.getReturnType());
                    }
                });
    }

    UserRepository userRepo(User currentUser) {
        return (UserRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{UserRepository.class},
                (proxy, method, args) -> {
                    // Both ways of reading return the same user: the service
                    // reads them with groups (findWithGroupsByUsername), so that
                    // the collection does not have to be fetched outside a
                    // transaction.
                    if ("findByUsername".equals(method.getName())
                            || "findWithGroupsByUsername".equals(method.getName())) {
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
