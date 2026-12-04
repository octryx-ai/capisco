package ai.octryx.capisco.application.controller;

import ai.octryx.capisco.application.service.ModuleDataSourceService;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

/** Where an operator binds the modules' data source needs; ADMIN only, as it decides which database a module reads. */
@RestController
@RequestMapping("/api/module-datasources")
public class ModuleDataSourceController {

    private final ModuleDataSourceService service;

    public ModuleDataSourceController(ModuleDataSourceService service) {
        this.service = service;
    }

    /** The needs of every installed module with the binding each has. */
    @GetMapping
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<List<ModuleDataSourceService.NeedView>> needs() {
        return ResponseEntity.ok(service.needsWithBindings());
    }

    @PutMapping("/{needKey}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> bind(@PathVariable String needKey,
                                  @RequestBody Map<String, Object> body,
                                  Authentication authentication) {
        Object raw = body.get("dataSourceId");
        if (raw == null) {
            return ResponseEntity.badRequest().body(Map.of("message", "dataSourceId is required"));
        }
        try {
            long id = Long.parseLong(String.valueOf(raw));
            return ResponseEntity.ok(service.bind(needKey, id,
                    authentication == null ? null : authentication.getName()));
        } catch (NumberFormatException e) {
            return ResponseEntity.badRequest().body(Map.of("message", "dataSourceId has to be a number"));
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(Map.of("message", e.getMessage()));
        }
    }

    @DeleteMapping("/{needKey}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Void> unbind(@PathVariable String needKey) {
        service.unbind(needKey);
        return ResponseEntity.noContent().build();
    }
}
