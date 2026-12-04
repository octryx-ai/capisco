package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderTemplate;
import ai.octryx.capisco.audit.service.AuditTrailService;
import ai.octryx.capisco.appbuilder.model.AppBuilderTheme;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/**
 * APIs for AppBuilder themes (design tokens) and container templates.
 * Reading: every logged-in user; writing: themes ADMIN only, shared templates ADMIN only,
 * own templates any editor (USER/ADMIN).
 */
@RestController
@RequestMapping("/api/appbuilder")
@PreAuthorize("isAuthenticated()")
public class AppBuilderThemeTemplateController {

    private final ai.octryx.capisco.appbuilder.repository.AppBuilderThemeRepository themeRepository;
    private final ai.octryx.capisco.appbuilder.repository.AppBuilderTemplateRepository templateRepository;
    private final AuditTrailService auditTrailService;

    public AppBuilderThemeTemplateController(ai.octryx.capisco.appbuilder.repository.AppBuilderThemeRepository themeRepository,
                                             ai.octryx.capisco.appbuilder.repository.AppBuilderTemplateRepository templateRepository,
                                             AuditTrailService auditTrailService) {
        this.themeRepository = themeRepository;
        this.templateRepository = templateRepository;
        this.auditTrailService = auditTrailService;
    }

    // ------------------------------------------------------------ Themes

    /** The active theme (for editor and viewer). 204 when none is active. */
    @GetMapping("/theme/active")
    public ResponseEntity<?> activeTheme() {
        return themeRepository.findFirstByActiveTrue()
                .<ResponseEntity<?>>map(ResponseEntity::ok)
                .orElse(ResponseEntity.noContent().build());
    }

    @GetMapping("/themes")
    public ResponseEntity<List<AppBuilderTheme>> allThemes() {
        return ResponseEntity.ok(themeRepository.findAll());
    }

    @PostMapping("/themes")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createTheme(@Valid @RequestBody AppBuilderTheme theme) {
        if (themeRepository.existsByName(theme.getName())) {
            return ResponseEntity.badRequest().body(Map.of("error", "The theme name already exists"));
        }
        theme.setId(null);
        if (theme.isActive()) {
            deactivateOthers(null);
        }
        AppBuilderTheme saved = themeRepository.save(theme);
        auditTrailService.record("CREATE", "THEME", String.valueOf(saved.getId()),
                "Created theme '" + saved.getName() + "'" + (saved.isActive() ? " (active)" : ""));
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    @PutMapping("/themes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateTheme(@PathVariable Long id, @Valid @RequestBody AppBuilderTheme changes) {
        return themeRepository.findById(id).<ResponseEntity<?>>map(existing -> {
            existing.setName(changes.getName());
            existing.setTokens(changes.getTokens());
            if (changes.isActive() && !existing.isActive()) {
                deactivateOthers(id);
            }
            existing.setActive(changes.isActive());
            AppBuilderTheme saved = themeRepository.save(existing);
            auditTrailService.record("UPDATE", "THEME", String.valueOf(saved.getId()),
                    "Updated theme '" + saved.getName() + "'" + (saved.isActive() ? " (active)" : ""));
            return ResponseEntity.ok(saved);
        }).orElse(ResponseEntity.notFound().build());
    }

    @DeleteMapping("/themes/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteTheme(@PathVariable Long id) {
        String name = themeRepository.findById(id).map(AppBuilderTheme::getName).orElse(null);
        if (name == null) {
            return ResponseEntity.notFound().build();
        }
        themeRepository.deleteById(id);
        auditTrailService.record("DELETE", "THEME", String.valueOf(id),
                "Deleted theme '" + name + "'");
        return ResponseEntity.noContent().build();
    }

    private void deactivateOthers(Long keepId) {
        themeRepository.findAll().forEach(t -> {
            if (t.isActive() && (keepId == null || !t.getId().equals(keepId))) {
                t.setActive(false);
                themeRepository.save(t);
            }
        });
    }

    // --------------------------------------------------------- Templates

    /** Shared templates and the caller's own; administrators see all. */
    @GetMapping("/templates")
    public ResponseEntity<List<AppBuilderTemplate>> allTemplates(Authentication auth) {
        boolean admin = isAdmin(auth);
        return ResponseEntity.ok(templateRepository.findAllByOrderByNameAsc().stream()
                .filter(t -> admin || t.shared() || auth.getName().equals(t.getCreatedBy()))
                .toList());
    }

    /** A builder's own template; only an administrator creates a shared (global) one. */
    @PostMapping("/templates")
    public ResponseEntity<?> createTemplate(@Valid @RequestBody AppBuilderTemplate template,
                                            Authentication auth) {
        boolean admin = isAdmin(auth);
        if (Boolean.TRUE.equals(template.getGlobal()) && !admin) {
            throw new AccessDeniedException("Only administrators create shared templates.");
        }
        template.setId(null);
        template.setCreatedBy(auth.getName());
        template.setGlobal(admin && !Boolean.FALSE.equals(template.getGlobal()));
        AppBuilderTemplate saved = templateRepository.save(template);
        auditTrailService.record("CREATE", "TEMPLATE", String.valueOf(saved.getId()),
                "Created template '" + saved.getName() + "'" + (saved.shared() ? " (shared)" : ""));
        return ResponseEntity.status(HttpStatus.CREATED).body(saved);
    }

    /** Administrators delete any template; a builder only an own template that is not shared. */
    @DeleteMapping("/templates/{id}")
    public ResponseEntity<?> deleteTemplate(@PathVariable Long id, Authentication auth) {
        AppBuilderTemplate template = templateRepository.findById(id).orElse(null);
        if (template == null) {
            return ResponseEntity.notFound().build();
        }
        if (!isAdmin(auth) && (template.shared() || !auth.getName().equals(template.getCreatedBy()))) {
            throw new AccessDeniedException("Only administrators delete shared templates or those of others.");
        }
        templateRepository.deleteById(id);
        auditTrailService.record("DELETE", "TEMPLATE", String.valueOf(id),
                "Deleted template '" + template.getName() + "'");
        return ResponseEntity.noContent().build();
    }

    private static boolean isAdmin(Authentication auth) {
        return auth != null && auth.getAuthorities().stream().anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
    }
}
