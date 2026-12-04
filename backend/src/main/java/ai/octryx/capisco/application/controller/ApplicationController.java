package ai.octryx.capisco.application.controller;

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

    public ApplicationController(ApplicationService applicationService) {
        this.applicationService = applicationService;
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
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getAllApplications() {
        return ResponseEntity.ok(applicationService.getAllApplications());
    }

    @GetMapping("/sections")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getSectionAssignments() {
        return ResponseEntity.ok(applicationService.getSectionAssignments());
    }

    @PostMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> create(@RequestBody Application application) {
        try {
            return ResponseEntity.status(HttpStatus.CREATED).body(applicationService.create(application));
        } catch (ApplicationService.AddressTakenException e) {
            return addressTaken(e);
        }
    }

    private static ResponseEntity<?> addressTaken(ApplicationService.AddressTakenException e) {
        return ResponseEntity.status(HttpStatus.CONFLICT)
            .body(Map.of("error", "application.addressTaken", "message", e.getMessage()));
    }

    @PutMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> update(@PathVariable Long id, @RequestBody Application application) {
        try {
            return applicationService.update(id, application)
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElseGet(() -> ResponseEntity.notFound().build());
        } catch (ApplicationService.AddressTakenException e) {
            return addressTaken(e);
        }
    }

    @DeleteMapping("/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id) {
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
