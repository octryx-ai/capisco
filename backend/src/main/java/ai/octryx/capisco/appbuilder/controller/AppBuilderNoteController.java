package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.appbuilder.model.AppBuilderNote;
import ai.octryx.capisco.appbuilder.repository.AppBuilderNoteRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Map;

/**
 * Notes on a business object. The key pair is supplied by the caller and
 * identifies that object (for example key="Order Id", value="A-1001"), so
 * notes line up with the records the object is kept in elsewhere.
 */
@RestController
@RequestMapping("/api/notes")
public class AppBuilderNoteController {

    private final AppBuilderNoteRepository repository;
    private final EntityRecordScope scope;

    public AppBuilderNoteController(AppBuilderNoteRepository repository,
                                    ai.octryx.capisco.tenant.TenantContextService tenants) {
        this.repository = repository;
        this.scope = new EntityRecordScope(tenants);
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<List<AppBuilderNote>> list(@RequestParam("key") String key,
                                                     @RequestParam("value") String value) {
        return ResponseEntity.ok(
                repository.findByEntityKeyIgnoreCaseAndEntityValueAndDeletedFalseOrderByCreatedAtDesc(key, value)
                        .stream().filter(note -> scope.allows(note.getTenantId())).toList());
    }

    @PostMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> create(@RequestBody Map<String, String> body, Authentication authentication) {
        String key = body.get("key");
        String value = body.get("value");
        String text = body.get("text");
        if (key == null || key.isBlank() || value == null || value.isBlank() || text == null || text.isBlank()) {
            return ResponseEntity.badRequest().body(Map.of("error", "key, value and text are mandatory"));
        }

        AppBuilderNote note = new AppBuilderNote();
        note.setEntityKey(key.trim());
        note.setEntityValue(value.trim());
        note.setText(text.length() > 4000 ? text.substring(0, 4000) : text);
        note.setAuthor(authentication != null ? authentication.getName() : "system");
        note.setTenantId(scope.ownTenant());
        note.setCreatedAt(LocalDateTime.now());
        return ResponseEntity.status(201).body(repository.save(note));
    }

    /** Only the author of a note may delete it - or an administrator. */
    @DeleteMapping("/{id}")
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> delete(@PathVariable Long id, Authentication authentication) {
        return repository.findById(id).filter(note -> scope.allows(note.getTenantId())).map(note -> {
            boolean isAdmin = authentication != null && authentication.getAuthorities().stream()
                    .anyMatch(a -> "ROLE_ADMIN".equals(a.getAuthority()));
            boolean isAuthor = authentication != null && authentication.getName().equals(note.getAuthor());
            if (!isAdmin && !isAuthor) {
                return ResponseEntity.status(403).body(Map.of("error", "Only the author may delete"));
            }
            note.setDeleted(true);
            repository.save(note);
            return ResponseEntity.noContent().build();
        }).orElseGet(() -> ResponseEntity.notFound().build());
    }
}
