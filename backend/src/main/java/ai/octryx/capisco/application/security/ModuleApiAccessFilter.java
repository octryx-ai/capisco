package ai.octryx.capisco.application.security;

import ai.octryx.capisco.moduleapi.CapiscoModuleDescriptor;
import ai.octryx.capisco.application.service.ApplicationAccessService;
import ai.octryx.capisco.application.service.ModuleSwitch;
import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.HttpMethod;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.filter.OncePerRequestFilter;

import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Carries an application's role restriction and its module switch over to the module's own REST paths.
 * Asks "is the module running" (404, every owned path) before "may this user in" (403, machine paths exempt).
 */
public class ModuleApiAccessFilter extends OncePerRequestFilter {

    private static final Logger log = LoggerFactory.getLogger(ModuleApiAccessFilter.class);

    /** prefix -> module id, in the order they were declared. */
    private final List<Map.Entry<String, String>> prefixes = new ArrayList<>();
    /** Prefixes a module declared as machine-facing: guarded by their own authorisation, not by tile visibility. */
    private final List<String> machinePrefixes = new ArrayList<>();
    /** Every path a module owns, machine paths and UI bundle included - the list the off switch closes. */
    private final List<Map.Entry<String, String>> owned = new ArrayList<>();
    private final ApplicationAccessService applicationAccess;
    private final ModuleSwitch moduleSwitch;

    public ModuleApiAccessFilter(List<CapiscoModuleDescriptor> descriptors,
                                 ApplicationAccessService applicationAccess,
                                 ModuleSwitch moduleSwitch) {
        this.applicationAccess = applicationAccess;
        this.moduleSwitch = moduleSwitch;
        for (CapiscoModuleDescriptor descriptor : descriptors) {
            String bundle = descriptor.getUiBundlePath();
            if (bundle != null && bundle.lastIndexOf('/') > 0) {
                owned.add(Map.entry(bundle.substring(0, bundle.lastIndexOf('/')), descriptor.getId()));
            }
            for (String prefix : descriptor.getApiPathPrefixes()) {
                if (prefix != null && !prefix.isBlank()) {
                    prefixes.add(Map.entry(prefix.trim(), descriptor.getId()));
                    owned.add(Map.entry(prefix.trim(), descriptor.getId()));
                }
            }
            for (String prefix : descriptor.getMachineApiPathPrefixes()) {
                if (prefix != null && !prefix.isBlank()) {
                    machinePrefixes.add(prefix.trim());
                    owned.add(Map.entry(prefix.trim(), descriptor.getId()));
                    log.info("Module '{}' declares '{}' as machine-facing: reachable without "
                            + "seeing the application, still subject to its own authorisation",
                            descriptor.getId(), prefix.trim());
                }
            }
        }
    }

    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
            throws ServletException, IOException {
        /*
         * Switched off is asked first and of every owned path, so a disabled module serves nothing (404, ADMIN included).
         */
        String owner = ownerOf(request);
        if (owner != null && !moduleSwitch.isOn(owner)) {
            log.info("Module '{}' is switched off: {} {}",
                    owner, request.getMethod(), request.getRequestURI());
            response.sendError(HttpServletResponse.SC_NOT_FOUND,
                    "Module " + owner + " is switched off");
            return;
        }
        String moduleId = moduleFor(request);
        if (moduleId != null && isMachineFacing(request)) {
            // Declared for programs. The endpoint's own @PreAuthorize decides.
            chain.doFilter(request, response);
            return;
        }
        if (moduleId != null && isAuthenticated() && !applicationAccess.canSeeModule(moduleId)) {
            log.info("Access denied: user '{}' may not see the application of module '{}' ({} {})",
                    currentName(), moduleId, request.getMethod(), request.getRequestURI());
            response.sendError(HttpServletResponse.SC_FORBIDDEN,
                    "No access to the application of module " + moduleId);
            return;
        }
        chain.doFilter(request, response);
    }

    /**
     * The path inside the application: without the context path, so that the
     * prefixes match also when the application runs under a base path
     * (APP_BASE_PATH / server.servlet.context-path).
     */
    static String pathOf(HttpServletRequest request) {
        String uri = request.getRequestURI();
        if (uri == null) {
            return null;
        }
        String context = request.getContextPath();
        return context != null && !context.isEmpty() && uri.startsWith(context) ? uri.substring(context.length()) : uri;
    }

    /** The module this path belongs to, whatever kind of path it is. */
    private String ownerOf(HttpServletRequest request) {
        String path = pathOf(request);
        if (path == null || HttpMethod.OPTIONS.matches(request.getMethod())) {
            return null;
        }
        for (Map.Entry<String, String> entry : owned) {
            String prefix = entry.getKey();
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                return entry.getValue();
            }
        }
        return null;
    }

    private boolean isMachineFacing(HttpServletRequest request) {
        String path = pathOf(request);
        for (String prefix : machinePrefixes) {
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                return true;
            }
        }
        return false;
    }

    /** The module whose paths this request falls into, or null. */
    private String moduleFor(HttpServletRequest request) {
        if (prefixes.isEmpty() || HttpMethod.OPTIONS.matches(request.getMethod())) {
            return null; // CORS preflight carries no credentials and reveals nothing
        }
        String path = pathOf(request);
        if (path == null) {
            return null;
        }
        for (Map.Entry<String, String> entry : prefixes) {
            String prefix = entry.getKey();
            // "/api/inventory" must not swallow "/api/inventoryx" by
            // accident - a prefix ends at a segment boundary or at the end.
            if (path.equals(prefix) || path.startsWith(prefix + "/")) {
                return entry.getValue();
            }
        }
        return null;
    }

    private boolean isAuthenticated() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth != null && auth.isAuthenticated() && !"anonymousUser".equals(auth.getPrincipal());
    }

    private String currentName() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        return auth == null ? null : auth.getName();
    }
}
