package ai.octryx.capisco.appbuilder.controller;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.group.GroupRepository;
import ai.octryx.capisco.role.AppRole;
import ai.octryx.capisco.role.AppRoleRepository;
import ai.octryx.capisco.user.User;
import ai.octryx.capisco.user.UserRepository;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.TreeSet;

/**
 * Pick lists of assignable roles and groups for the page permission dialog. Merges user role strings and AppRole
 * entries so everything grantable is offered.
 */
@RestController
@RequestMapping("/api/appbuilder/v2/permission-subjects")
public class AppBuilderPermissionSubjectController {

    private final UserRepository userRepo;
    private final GroupRepository groupRepo;
    private final AppRoleRepository appRoleRepo;

    public AppBuilderPermissionSubjectController(UserRepository userRepo,
                                                 GroupRepository groupRepo,
                                                 AppRoleRepository appRoleRepo) {
        this.userRepo = userRepo;
        this.groupRepo = groupRepo;
        this.appRoleRepo = appRoleRepo;
    }

    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<?> list() {
        // Roles: the auth roles actually assigned plus the maintained AppRoles
        Set<String> roles = new TreeSet<>();
        for (User u : userRepo.findAll()) {
            if (u.getRoles() == null) continue;
            for (String r : u.getRoles()) {
                String norm = normalize(r);
                if (norm != null && !norm.isBlank()) roles.add(norm);
            }
        }
        for (AppRole r : appRoleRepo.findAll()) {
            String norm = normalize(r.getRoleName());
            if (norm != null && !norm.isBlank()) roles.add(norm);
        }

        List<Map<String, Object>> groups = groupRepo.findAll().stream().map(g -> {
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", g.getId());
            m.put("name", g.getName());
            m.put("tenantId", g.getTenant() != null ? g.getTenant().getId() : null);
            return m;
        }).toList();

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("roles", roles);
        out.put("groups", groups);
        return ResponseEntity.ok(out);
    }

    private static String normalize(String role) {
        if (role == null) return null;
        String r = role.trim().toUpperCase();
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }
}
