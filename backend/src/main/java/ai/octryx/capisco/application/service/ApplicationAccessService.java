package ai.octryx.capisco.application.service;

import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.repository.ApplicationRepository;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.Collections;
import java.util.HashSet;
import java.util.Set;

/**
 * The one place that answers "may this user see this application?", asked by tile, menu, pages, module list and APIs.
 * No role entry means everyone, otherwise any listed role or ADMIN; {@code active} and deleted applications restrict nothing.
 */
@Service
public class ApplicationAccessService {

    /**
     * The administrator role, spelled the same way the page permissions spell
     * it ({@code AppBuilderPageAccessService.ADMIN_ROLE}). Not shared through a
     * constant of the App Builder on purpose: the direction of the dependency
     * runs the other way round - the App Builder reaches into this package, not
     * this package into the App Builder.
     */
    private static final String ADMIN_ROLE = "ADMIN";

    private final ApplicationRepository applicationRepository;


    private ai.octryx.capisco.stage.StageService stageService;

    /** Optional so that plain unit tests can build the service; in the application it is always there. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setStageService(ai.octryx.capisco.stage.StageService stageService) {
        this.stageService = stageService;
    }

    private boolean onThisStage(String stages) {
        return stageService == null || stageService.allows(stages);
    }

    public ApplicationAccessService(ApplicationRepository applicationRepository) {
        this.applicationRepository = applicationRepository;
    }

    /**
     * The rule free of context: no roles means everyone, otherwise a matching role; an ADMIN is never shut out,
     * as at page level. Hiding a tile from oneself belongs in personal settings, not in a permission.
     */
    public boolean isVisible(Application application, Set<String> roles) {
        if (application == null) {
            return true; // nothing to restrict
        }
        // marked for other stages: does not exist here - for administrators neither (they manage it in the admin view)
        if (!onThisStage(application.getStages())) {
            return false;
        }
        Set<String> held = normalize(roles);
        if (held.contains(ADMIN_ROLE)) {
            return true;
        }
        Set<String> required = normalize(application.getRoles());
        if (required.isEmpty()) {
            return true;
        }
        for (String role : required) {
            if (held.contains(role)) {
                return true;
            }
        }
        return false;
    }

    /** May the logged-in user see this application? */
    @Transactional(readOnly = true)
    public boolean canSeeApplication(Long applicationId) {
        if (applicationId == null) {
            return true;
        }
        return canSeeApplication(applicationId, currentRoles());
    }

    /** Registered subject roles; never inherits the caller's session. */
    @Transactional(readOnly = true)
    public boolean canSeeApplication(Long applicationId, Set<String> roles) {
        if (applicationId == null) return true;
        return applicationRepository.findById(applicationId)
                .map(app -> isVisible(app, roles)).orElse(true);
    }

    /** May the logged-in user see the application of this module JAR? */
    @Transactional(readOnly = true)
    public boolean canSeeModule(String moduleId) {
        if (moduleId == null) {
            return true;
        }
        Set<String> roles = currentRoles();
        return applicationRepository.findAll().stream()
                .filter(app -> moduleId.equals(app.getModuleId()))
                .findFirst()
                .map(app -> isVisible(app, roles))
                .orElse(true); // a module without a registered application is not restricted
    }

    /** Ids of the applications the logged-in user may not see, in one query instead of one per row. */
    @Transactional(readOnly = true)
    public Set<Long> hiddenApplicationIds() {
        Set<String> roles = currentRoles();
        Set<Long> hidden = new HashSet<>();
        for (Application app : applicationRepository.findAll()) {
            if (app.getId() != null && !isVisible(app, roles)) {
                hidden.add(app.getId());
            }
        }
        return hidden;
    }

    /** Roles of the logged-in user, without the ROLE_ prefix and upper case. */
    public Set<String> currentRoles() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        if (auth == null || !auth.isAuthenticated() || auth.getAuthorities() == null) {
            return Collections.emptySet();
        }
        Set<String> roles = new HashSet<>();
        for (GrantedAuthority authority : auth.getAuthorities()) {
            String role = normalizeRole(authority.getAuthority());
            if (role != null && !role.isBlank()) {
                roles.add(role);
            }
        }
        return roles;
    }

    private static Set<String> normalize(Set<String> roles) {
        Set<String> out = new HashSet<>();
        if (roles == null) {
            return out;
        }
        for (String role : roles) {
            String normalized = normalizeRole(role);
            if (normalized != null && !normalized.isBlank()) {
                out.add(normalized);
            }
        }
        return out;
    }

    /**
     * Same normalisation as the page permissions use, written out here on
     * purpose: the application layer must not have to reach into the App Builder
     * for a two-line rule, and the App Builder already depends on this package.
     */
    private static String normalizeRole(String role) {
        if (role == null) {
            return null;
        }
        String r = role.trim().toUpperCase();
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }
}
