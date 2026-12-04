package ai.octryx.capisco.menu;

import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.role.AppRoleService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/menu")
public class MenuController {
    
    @Autowired
    private AppRoleService appRoleService;
    
    // Other menu-related endpoints would go here
    
    @GetMapping("/available-roles")
    @PreAuthorize("hasRole('ADMIN')") // Only admins can access this
    public ResponseEntity<List<AppRole>> getAvailableMenuRoles() {
        // Return all available roles for menu management
        List<AppRole> roles = appRoleService.findAllRoles();
        return ResponseEntity.ok(roles);
    }
}
