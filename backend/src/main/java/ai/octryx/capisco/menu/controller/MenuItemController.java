package ai.octryx.capisco.menu.controller;

import ai.octryx.capisco.menu.model.MenuItem;
import ai.octryx.capisco.menu.service.MenuItemService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.web.bind.annotation.*;

import java.util.*;
import java.util.stream.Collectors;

@RestController
@RequestMapping("/api/menu")
public class MenuItemController {

    private final MenuItemService menuItemService;
    
    @Autowired
    public MenuItemController(MenuItemService menuItemService) {
        this.menuItemService = menuItemService;
    }
    
    /**
     * Get menu structure for the authenticated user
     *
     * Every logged-in user: what they see in it is filtered by the method itself
     * according to their roles. Nobody may come here anonymously - otherwise the
     * structure of the application would be readable before logging in.
     */
    @GetMapping
    @PreAuthorize("isAuthenticated()")
    public ResponseEntity<?> getMenu() {
        try {
            // Get current user's authentication to extract roles
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            Set<String> roles = auth.getAuthorities().stream()
                .map(GrantedAuthority::getAuthority)
                .map(role -> role.startsWith("ROLE_") ? role.substring(5) : role)
                .collect(Collectors.toSet());
                
            // Use existing method with extracted roles
            List<Map<String, Object>> menuStructure = menuItemService.getMenuStructureForRoles(roles);
            return ResponseEntity.ok(menuStructure);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to retrieve menu", "message", e.getMessage()));
        }
    }
    
    /**
     * Admin endpoints for menu management
     */
    @GetMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getAllMenuItems() {
        try {
            List<MenuItem> menuItems = menuItemService.getAllMenuItems();
            return ResponseEntity.ok(menuItems);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to retrieve menu items", "message", e.getMessage()));
        }
    }
    
    @GetMapping("/admin/structure")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getMenuStructure() {
        try {
            List<Map<String, Object>> menuStructure = menuItemService.getMenuStructure();
            return ResponseEntity.ok(menuStructure);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to retrieve menu structure", "message", e.getMessage()));
        }
    }
    
    @GetMapping("/admin/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> getMenuItem(@PathVariable Long id) {
        try {
            return menuItemService.getMenuItemById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to retrieve menu item", "message", e.getMessage()));
        }
    }
    
    @PostMapping("/admin")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> createMenuItem(@RequestBody MenuItem menuItem) {
        try {
            MenuItem created = menuItemService.createMenuItem(menuItem);
            return ResponseEntity.status(HttpStatus.CREATED).body(created);
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to create menu item", "message", e.getMessage()));
        }
    }
    
    @PutMapping("/admin/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> updateMenuItem(@PathVariable Long id, @RequestBody MenuItem menuItem) {
        try {
            MenuItem updated = menuItemService.updateMenuItem(id, menuItem);
            return ResponseEntity.ok(updated);
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to update menu item", "message", e.getMessage()));
        }
    }
    
    @DeleteMapping("/admin/{id}")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> deleteMenuItem(@PathVariable Long id) {
        try {
            menuItemService.deleteMenuItem(id);
            return ResponseEntity.noContent().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to delete menu item", "message", e.getMessage()));
        }
    }
    
    @PostMapping("/admin/{id}/reorder")
    @PreAuthorize("hasRole('ADMIN')")
    public ResponseEntity<?> reorderMenuItem(@PathVariable Long id, @RequestBody Map<String, Object> body) {
        try {
            // Get the direction (up/down) and targetItemId from request
            String direction = (String) body.get("direction");
            Long targetItemId = null;
            
            // Convert to Long if provided
            if (body.get("targetItemId") != null) {
                if (body.get("targetItemId") instanceof Integer) {
                    targetItemId = ((Integer) body.get("targetItemId")).longValue();
                } else if (body.get("targetItemId") instanceof Long) {
                    targetItemId = (Long) body.get("targetItemId");
                } else if (body.get("targetItemId") instanceof String) {
                    targetItemId = Long.parseLong((String) body.get("targetItemId"));
                }
            }
            
            // If we have explicit direction and target, use the new method
            if (direction != null && targetItemId != null) {
                menuItemService.swapMenuItemPositions(id, targetItemId, direction);
                return ResponseEntity.ok(Map.of("message", "Menu item reordered successfully"));
            }
            
            // Fallback to the original position-based method
            Integer newPosition = null;
            if (body.get("position") != null) {
                if (body.get("position") instanceof Integer) {
                    newPosition = (Integer) body.get("position");
                } else if (body.get("position") instanceof String) {
                    newPosition = Integer.parseInt((String) body.get("position"));
                } else if (body.get("position") instanceof Double) {
                    newPosition = ((Double) body.get("position")).intValue();
                }
            }
            
            if (newPosition == null) {
                return ResponseEntity.badRequest().body(Map.of("error", "Position is required"));
            }
            
            menuItemService.reorderMenuItems(id, newPosition);
            return ResponseEntity.ok(Map.of("message", "Menu item reordered successfully"));
        } catch (NoSuchElementException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR)
                .body(Map.of("error", "Failed to reorder menu item", "message", e.getMessage()));
        }
    }
}