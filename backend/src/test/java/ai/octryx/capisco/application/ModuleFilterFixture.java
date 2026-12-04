package ai.octryx.capisco.application;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.moduleapi.ModuleMenuItem;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import ai.octryx.capisco.application.security.ModuleApiAccessFilter;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import org.junit.jupiter.api.AfterEach;
import org.springframework.mock.web.MockFilterChain;
import org.springframework.mock.web.MockHttpServletRequest;
import org.springframework.mock.web.MockHttpServletResponse;
import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.util.Arrays;
import java.util.Collection;
import java.util.HashSet;
import java.util.List;
import java.util.Optional;
import java.util.Set;
import java.util.stream.Collectors;

/** Shared fixture of {@link ModuleApiAccessFilterTest} and {@link ModuleSwitchFilterTest}. */
abstract class ModuleFilterFixture {

    static final String MODULE = "alpha";

    @AfterEach
    void clearContext() {
        SecurityContextHolder.clearContext();
    }

    protected ApplicationRepository switchedOff() {
        Application off = app(1L, MODULE, Set.of());
        off.setModuleEnabled(false);
        return repository(off);
    }

    /** A filter whose module declares a machine-facing prefix and a bundle. */
    protected ModuleApiAccessFilter machineFilter(ApplicationRepository repo) {
        CapiscoModuleDescriptor machine = new CapiscoModuleDescriptor() {
            @Override public String getId() { return MODULE; }
            @Override public String getName() { return MODULE; }
            @Override public String getVersion() { return "1.0.0"; }
            @Override public String getDescription() { return MODULE; }
            @Override public String getIcon() { return "Box"; }
            @Override public String getColor() { return "#2563eb"; }
            @Override public String getStartPath() { return "/" + MODULE; }
            @Override public String getUiBundlePath() { return "/module-ui/alpha/bundle.js"; }
            @Override public List<ModuleMenuItem> getMenuItems() { return List.of(); }
            @Override public List<String> getApiPathPrefixes() { return List.of("/api/alpha"); }
            @Override public List<String> getMachineApiPathPrefixes() { return List.of("/rest/v1"); }
        };
        return new ModuleApiAccessFilter(List.of(machine),
                new ApplicationAccessService(repo), new ModuleSwitch(repo));
    }

    protected MockHttpServletResponse call(String path, ApplicationRepository repo) throws Exception {
        MockHttpServletRequest request = new MockHttpServletRequest("GET", path);
        MockHttpServletResponse response = new MockHttpServletResponse();
        filter(repo).doFilter(request, response, new MockFilterChain());
        return response;
    }

    protected ModuleApiAccessFilter filter(ApplicationRepository repo) {
        return new ModuleApiAccessFilter(
                List.of(descriptor(MODULE, List.of("/api/alpha"))),
                new ApplicationAccessService(repo), new ModuleSwitch(repo));
    }

    protected ApplicationRepository restrictedTo(String role) {
        return repository(app(1L, MODULE, Set.of(role)));
    }

    protected ApplicationRepository unrestricted() {
        return repository(app(1L, MODULE, Set.of()));
    }

    protected void signIn(String username, String... roles) {
        Collection<SimpleGrantedAuthority> authorities = Arrays.stream(roles)
                .map(r -> new SimpleGrantedAuthority("ROLE_" + r))
                .collect(Collectors.toList());
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken(username, "n/a", authorities));
    }

    protected static Application app(Long id, String moduleId, Set<String> roles) {
        Application a = new Application();
        a.setId(id);
        a.setName(moduleId);
        a.setModuleId(moduleId);
        a.setType("MODULE");
        a.setActive(true);
        a.setRoles(new HashSet<>(roles));
        return a;
    }

    protected static CapiscoModuleDescriptor descriptor(String id, List<String> prefixes) {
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
            @Override public List<String> getApiPathPrefixes() { return prefixes; }
        };
    }

    protected ApplicationRepository repository(Application... stored) {
        List<Application> all = Arrays.asList(stored);
        return (ApplicationRepository) Proxy.newProxyInstance(
                getClass().getClassLoader(),
                new Class<?>[]{ApplicationRepository.class},
                (proxy, method, args) -> switch (method.getName()) {
                    case "findAll", "findAllByOrderBySortOrderAscNameAsc",
                         "findByActiveTrueOrderBySortOrderAscNameAsc" -> all;
                    case "findById" -> all.stream()
                            .filter(a -> a.getId() != null && a.getId().equals(args[0]))
                            .findFirst();
                    default -> {
                        Class<?> type = method.getReturnType();
                        if (type == Optional.class) yield Optional.empty();
                        if (Collection.class.isAssignableFrom(type)) yield List.of();
                        if (type == boolean.class) yield false;
                        if (type == long.class) yield 0L;
                        if (type == int.class) yield 0;
                        yield null;
                    }
                });
    }
}
