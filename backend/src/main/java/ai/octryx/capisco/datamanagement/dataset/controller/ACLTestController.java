package ai.octryx.capisco.datamanagement.dataset.controller;

import ai.octryx.capisco.datamanagement.dataset.service.UserContextService;
import ai.octryx.capisco.datamanagement.dataset.service.SQLQueryModifier;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;

import java.util.HashMap;
import java.util.List;
import java.util.Map;

/** Endpoints for checking the ACL and RLS setup of the current user. */
@RestController
@RequestMapping("/api/datasets/acl-test")
@CrossOrigin(origins = {"http://localhost:3000", "http://127.0.0.1:3000"})
public class ACLTestController {
    
    private static final Logger logger = LoggerFactory.getLogger(ACLTestController.class);
    
    private final UserContextService userContextService;
    private final SQLQueryModifier sqlQueryModifier;
    
    @Autowired
    public ACLTestController(UserContextService userContextService, SQLQueryModifier sqlQueryModifier) {
        this.userContextService = userContextService;
        this.sqlQueryModifier = sqlQueryModifier;
    }
    
    /**
     * Test endpoint to check current user's access context
     */
    @GetMapping("/user-context")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    public ResponseEntity<Map<String, Object>> getUserContext() {
        logger.info("Testing user context for ACL");
        
        Map<String, Object> context = new HashMap<>();
        
        try {
            context.put("userSummary", userContextService.getCurrentUserAccessSummary());
            context.put("isAdmin", userContextService.isCurrentUserAdmin());
            context.put("hasDatasetAccess", userContextService.hasDatasetAccess());
            context.put("userRoles", userContextService.getCurrentUserRoles());
            context.put("userGroups", userContextService.getCurrentUserGroups().size());
            context.put("rlsClauses", userContextService.getCurrentUserRlsClauses());

            // Identifier, name and group count: /acl-management presents the response as an entry
            // of a list ("User Contexts") and hides every entry without a user name.
            userContextService.getCurrentUser().ifPresent(user -> {
                context.put("id", user.getId());
                context.put("username", user.getUsername());
                context.put("email", user.getEmail());
            });
            context.put("groupCount", userContextService.getCurrentUserGroups().size());

            return ResponseEntity.ok(context);
        } catch (Exception e) {
            logger.error("Error getting user context: {}", e.getMessage(), e);
            context.put("error", "Failed to get user context: " + e.getMessage());
            return ResponseEntity.status(500).body(context);
        }
    }
    
    /**
     * Test endpoint to demonstrate RLS query modification
     */
    @PostMapping("/test-rls")
    @PreAuthorize("hasAnyRole('USER', 'ADMIN')")
    public ResponseEntity<Map<String, Object>> testRLS(@RequestBody Map<String, Object> request) {
        logger.info("Testing RLS query modification");
        
        Map<String, Object> result = new HashMap<>();
        
        try {
            String originalQuery = (String) request.get("query");
            if (originalQuery == null || originalQuery.trim().isEmpty()) {
                originalQuery = "SELECT * FROM events LIMIT 10";
            }
            
            // Get user context
            String userSummary = userContextService.getCurrentUserAccessSummary();
            boolean isAdmin = userContextService.isCurrentUserAdmin();
            List<String> rlsClauses = userContextService.getCurrentUserRlsClauses();
            
            result.put("originalQuery", originalQuery);
            result.put("userSummary", userSummary);
            result.put("isAdmin", isAdmin);
            result.put("rlsClauses", rlsClauses);

            // The result display reads exactly these two fields.
            result.put("hasAccess", userContextService.hasDatasetAccess());
            result.put("adminBypass", isAdmin);
            
            // Apply RLS if not admin
            String modifiedQuery = originalQuery;
            if (!isAdmin && !rlsClauses.isEmpty()) {
                modifiedQuery = sqlQueryModifier.injectRlsClauses(originalQuery, rlsClauses);
            }
            
            result.put("modifiedQuery", modifiedQuery);
            result.put("rlsApplied", !modifiedQuery.equals(originalQuery));
            
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            logger.error("Error testing RLS: {}", e.getMessage(), e);
            result.put("error", "Failed to test RLS: " + e.getMessage());
            return ResponseEntity.status(500).body(result);
        }
    }
    
    /**
     * Test endpoint to validate RLS clauses
     */
    @PostMapping("/validate-rls")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<Map<String, Object>> validateRLS(@RequestBody Map<String, Object> request) {
        logger.info("Testing RLS clause validation");
        
        Map<String, Object> result = new HashMap<>();
        
        try {
            @SuppressWarnings("unchecked")
            List<String> clauses = (List<String>) request.get("clauses");
            
            if (clauses == null) {
                result.put("error", "No clauses provided");
                return ResponseEntity.badRequest().body(result);
            }
            
            result.put("clauses", clauses);
            result.put("valid", sqlQueryModifier.areValidRlsClauses(clauses));
            
            // Test individual clause validation
            Map<String, Boolean> individualValidation = new HashMap<>();
            for (String clause : clauses) {
                individualValidation.put(clause, sqlQueryModifier.isValidRlsClause(clause));
            }
            result.put("individualValidation", individualValidation);
            
            return ResponseEntity.ok(result);
        } catch (Exception e) {
            logger.error("Error validating RLS: {}", e.getMessage(), e);
            result.put("error", "Failed to validate RLS: " + e.getMessage());
            return ResponseEntity.status(500).body(result);
        }
    }
}
