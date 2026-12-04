package ai.octryx.capisco.application;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import ai.octryx.capisco.application.controller.ModuleController;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.application.service.ModuleRegistry;
import ai.octryx.capisco.menu.repository.MenuItemRepository;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.junit.jupiter.api.AfterEach;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** Shared fixture of {@link ApplicationVisibilityTest} and {@link ApplicationEntryPointsTest}. */
abstract class ApplicationVisibilityFixture {

    static final String OPEN_TO_ALL = "open-app";
    static final String RESTRICTED = "restricted-app";

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    protected void signIn(String username, String... roles) {
        Collection<SimpleGrantedAuthority> authorities = Arrays.stream(roles)
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));
    }

    protected static Application app(Long id, String name, String moduleId, Set<String> roles) {
        Application a = new Application();
        a.setId(id);
        a.setName(name);
        a.setModuleId(moduleId);
        a.setType(moduleId == null ? "BUILDER" : "MODULE");
        a.setActive(true);
        a.setSortOrder(id == null ? 0 : id.intValue());
        a.setRoles(new java.util.HashSet<>(roles));
        return a;
    }

    @SuppressWarnings("unchecked")
    protected static List<String> names(List<Map<String, Object>> dtos) {
        return dtos.stream().map(d -> (String) d.get("name")).collect(Collectors.toList());
    }

    @SuppressWarnings("unchecked")
    protected static List<String> moduleIds(ModuleController controller) {
        return controller.getModules().getBody().stream()
                .map(m -> (String) m.get("id"))
                .collect(Collectors.toList());
    }

    protected ApplicationAccessService access(Application... stored) {
        return new ApplicationAccessService(repository(stored));
    }

    protected ApplicationService applicationService(ApplicationRepository repo) {
        MenuItemRepository menus = (MenuItemRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{MenuItemRepository.class},
                (proxy, method, args) -> defaultFor(method.getReturnType()));
        return new ApplicationService(repo, menus, new MenuItemService(menus),
                new ApplicationAccessService(repo), new ModuleSwitch(repo));
    }

    protected ModuleController moduleController(ApplicationRepository repo) {
        MenuItemRepository menus = (MenuItemRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{MenuItemRepository.class},
                (proxy, method, args) -> defaultFor(method.getReturnType()));
        ModuleRegistry registry = new ModuleRegistry(
                List.of(descriptor(OPEN_TO_ALL), descriptor(RESTRICTED)), repo, menus);
        return new ModuleController(registry, new ApplicationAccessService(repo),
                new ModuleSwitch(repo));
    }

    protected static CapiscoModuleDescriptor descriptor(String id) {
        return new CapiscoModuleDescriptor() {
            @Override public String getId() { return id; }
            @Override public String getName() { return id; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return id; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/" + id; }
            @Override public String getUiBundlePath() { return "/module-ui/" + id + "/bundle.js"; }
            @Override public List<ModuleMenuItem> getMenuItems() { return List.of(); }
        };
    }

    /** A store holding exactly the applications handed in. */
    protected ApplicationRepository repository(Application... stored) {
        List<Application> all = Arrays.asList(stored);
        return (ApplicationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApplicationRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findAll", "findAllByOrderBySortOrderAscNameAsc" -> all;
                    case "findByActiveTrueOrderBySortOrderAscNameAsc" -> all.stream()
                            .filter(a -> Boolean.TRUE.equals(a.getActive()))
                            .collect(Collectors.toList());
                    case "findById" -> all.stream()
                            .filter(a -> a.getId() != null && a.getId().equals(args[0]))
                            .findFirst();
                    case "save" -> args[0];
                    default -> defaultFor(method.getReturnType());
                });
    }

    protected static Object defaultFor(Class<?> type) {
        if (type == Optional.class) return Optional.empty();
        if (Collection.class.isAssignableFrom(type)) return List.of();
        if (type == boolean.class) return false;
        if (type == long.class) return 0L;
        if (type == int.class) return 0;
        return null;
    }
}
