package ai.octryx.capisco.i18n.controller;

import ai.octryx.capisco.i18n.model.Namespace;
import ai.octryx.capisco.i18n.service.NamespaceService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Namespaces of the translations: reading needs a sign-in (the login form uses its built-in texts), changing is ADMIN.
 * /init and /fix-visibility write across the whole set and are ADMIN too.
 */
@RestController
@PreAuthorize("hasRole('ADMIN')")
@RequestMapping("/api/namespaces")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
public class NamespaceController {

    private final NamespaceService namespaceService;

    @Autowired
    public NamespaceController(NamespaceService namespaceService) {
        this.namespaceService = namespaceService;
    }

    /**
     * Get all namespaces
     * @return list of all namespaces
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping
    public ResponseEntity<List<Namespace>> getAllNamespaces() {
        List<Namespace> namespaces = namespaceService.getAllNamespaces();
        
        // Debug logging: Check how isPublic is being processed for core namespaces
        for (Namespace ns : namespaces) {
            if (ns.getNamespaceKey().equals("translation") || ns.getNamespaceKey().equals("common") || ns.getNamespaceKey().equals("core")) {
                System.out.println("DEBUG - Core namespace: " + ns.getNamespaceKey() + " - isPublic value: " + ns.isPublic());
            }
        }
        
        return ResponseEntity.ok(namespaces);
    }

    /**
     * Get all active namespaces
     * @return list of active namespaces
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/active")
    public ResponseEntity<List<Namespace>> getActiveNamespaces() {
        List<Namespace> namespaces = namespaceService.getActiveNamespaces();
        return ResponseEntity.ok(namespaces);
    }
    
    /**
     * Get public namespaces (available without authentication)
     * @return list of public namespaces
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/public")
    public ResponseEntity<List<Namespace>> getPublicNamespaces() {
        List<Namespace> namespaces = namespaceService.getPublicNamespaces();
        return ResponseEntity.ok(namespaces);
    }
    
    /**
     * Get authenticated-only namespaces
     * @return list of authenticated namespaces
     */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/authenticated")
    public ResponseEntity<List<Namespace>> getAuthenticatedNamespaces() {
        List<Namespace> namespaces = namespaceService.getAuthenticatedNamespaces();
        return ResponseEntity.ok(namespaces);
    }

    /** Get a namespace by its ID */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/{id}")
    public ResponseEntity<Namespace> getNamespaceById(@PathVariable Long id) {
        return namespaceService.getNamespaceById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Get a namespace by its key */
    @PreAuthorize("isAuthenticated()")
    @GetMapping("/key/{key}")
    public ResponseEntity<Namespace> getNamespaceByKey(@PathVariable String key) {
        return namespaceService.getNamespaceByKey(key)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    /** Create a new namespace */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping
    public ResponseEntity<?> createNamespace(@RequestBody Namespace namespace) {
        try {
            Namespace createdNamespace = namespaceService.createNamespace(namespace);
            return ResponseEntity.status(HttpStatus.CREATED).body(createdNamespace);
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /** Update an existing namespace */
    @PreAuthorize("hasRole('ADMIN')")
    @PutMapping("/{id}")
    public ResponseEntity<?> updateNamespace(@PathVariable Long id, @RequestBody Namespace namespaceDetails) {
        try {
            Namespace updatedNamespace = namespaceService.updateNamespace(id, namespaceDetails);
            return ResponseEntity.ok(updatedNamespace);
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /** Delete a namespace */
    @PreAuthorize("hasRole('ADMIN')")
    @DeleteMapping("/{id}")
    public ResponseEntity<?> deleteNamespace(@PathVariable Long id) {
        try {
            namespaceService.deleteNamespace(id);
            return ResponseEntity.noContent().build();
        } catch (IllegalArgumentException e) {
            Map<String, String> response = new HashMap<>();
            response.put("error", e.getMessage());
            return ResponseEntity.badRequest().body(response);
        }
    }

    /**
     * Initialize default namespaces
     * @return success message
     */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/init")
    public ResponseEntity<Map<String, String>> initializeDefaultNamespaces() {
        namespaceService.initializeDefaultNamespaces();
        
        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Default namespaces initialized");
        
        return ResponseEntity.ok(response);
    }

    /**
     * Fix namespace visibility settings (make 'translation' and 'common' public)
     * @return success status
     */
    @PreAuthorize("hasRole('ADMIN')")
    @PostMapping("/fix-visibility")
    public ResponseEntity<Map<String, String>> fixNamespaceVisibility() {
        namespaceService.updateCoreNamespacesVisibility();
        
        Map<String, String> response = new HashMap<>();
        response.put("status", "success");
        response.put("message", "Namespace visibility settings fixed");
        
        return ResponseEntity.ok(response);
    }
}