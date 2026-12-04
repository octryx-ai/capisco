package ai.octryx.capisco.role.controller;

import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.role.AppRoleService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

/**
 * Read-only role names, open to USER for the App Builder's visibility pick lists; changes go through /api/app-roles (ADMIN).
 */
@RestController
@RequestMapping("/api/roles")
public class RoleController {

    @Autowired
    private AppRoleService appRoleService;

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<List<AppRole>> getAllRoles() {
        List<AppRole> roles = appRoleService.findAllRoles();
        return ResponseEntity.ok(roles);
    }
    
    // Other role-related endpoints...
}