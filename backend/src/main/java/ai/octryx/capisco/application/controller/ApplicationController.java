package ai.octryx.capisco.application.controller;

import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.application.model.Application;
import ai.octryx.capisco.application.service.ApplicationService;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/applications")
public class ApplicationController {

    private final ApplicationService applicationService;

    /** Workspace placement; optional so plain unit tests can build the controller. */
    private ai.octryx.capisco.workspace.ApplicationPlacement placement;

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
    }

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    void setPlacement(ai.octryx.capisco.workspace.ApplicationPlacement placement) {
        this.placement = placement;
    }

    /** Applications of the logged-in user with their menu trees, cut down to the caller's roles. */
    @GetMapping("/mine")
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> getMyApplications() {
        Authentication auth = SecurityContextHolder.getContext().getAuthentication();
        Set<String> roles = auth.getAuthorities().stream()
            .map(GrantedAuthority::getAuthority)
            .map(role -> role.startsWith("ROLE_") ? role.substring(5) : role)
            .collect(Collectors.toSet());
        return ResponseEntity.ok(applicationService.getApplicationsForRoles(roles));
    }

    @GetMapping
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> getAllApplications() {
        List<Map<String, Object>> all = applicationService.getAllApplications();
        return ResponseEntity.ok(placement == null ? all : placement.decorate(all));
    }

    @GetMapping("/sections")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getSectionAssignments() {
        return ResponseEntity.ok(applicationService.getSectionAssignments());
    }

    @PostMapping
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> create(@RequestBody Application application,
                                    @RequestParam(required = false) Long workspaceId) {
        try {
            Long target = placement == null ? null : placement.checkNew(workspaceId);
            Application created = applicationService.create(application);
            if (target != null) placement.place(created.getId(), target);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (ApplicationService.AddressTakenException e) {
            return addressTaken(e);
        }
    }

    private static ResponseEntity<?> addressTaken(ApplicationService.AddressTakenException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(Map.of("error", "application.addressTaken", "message", e.getMessage()));
    }

    @PutMapping("/{id}")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Application application) {
        if (placement != null) placement.checkChange(id);
        try {
            return applicationService.update(id, application)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (ApplicationService.AddressTakenException e) {
            return addressTaken(e);
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize(WorkspaceAccess.MAY_BUILD)
    public ResponseEntity<?> delete(@PathVariable Long id) {
        if (placement != null) placement.checkChange(id);
        return applicationService.delete(id)
            ? ResponseEntity.noContent().build()
            : ResponseEntity.notFound().build();
    }

    /** Sets the top-level menu sections of this application (children follow automatically). */
    @PutMapping("/{id}/sections")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> assignSections(@PathVariable Long id, @RequestBody Map<String, List<Long>> body) {
        applicationService.assignSections(id, body.getOrDefault("sectionIds", List.of()));
        return ResponseEntity.ok(Map.of("status", "ok"));
    }
}
