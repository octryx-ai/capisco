package ai.octryx.capisco.group;

import ai.octryx.capisco.role.AppRole; // Import AppRole
import ai.octryx.capisco.role.AppRoleService; // Import AppRoleService
import ai.octryx.capisco.tenant.Tenant; // Import Tenant
import ai.octryx.capisco.tenant.TenantService; // Import TenantService
import jakarta.validation.Valid;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Map; // For RLS validation payload
import java.util.Optional;
import java.util.stream.Collectors;

// Updated DTO to include Tenant and Role info
class GroupListDTO {
    public Long id;
    public String name;
    public String description;
    public int memberCount;
    public String tenantName; // Add tenant name
    public Long tenantId;     // Add tenant ID
    public String roleName;   // Add role name
    public Long roleId;       // Add role ID

    public GroupListDTO(Group group) {
        this.id = group.getId();
        this.name = group.getName();
        this.description = group.getDescription();
        this.memberCount = group.getMemberCount();
        this.tenantName = group.getTenant() != null ? group.getTenant().getName() : null;
        this.tenantId = group.getTenant() != null ? group.getTenant().getId() : null;
        this.roleName = group.getRole() != null ? group.getRole().getRoleName() : null;
        this.roleId = group.getRole() != null ? group.getRole().getId() : null;
        // Exclude ssoRole and rowLevelSecurity from list view for brevity
    }
}

// DTO for data needed in the Group form (Create/Edit)
class GroupFormDataDTO {
    public Group group; // Existing group data for editing (null for create)
    public List<Tenant> availableTenants;
    public List<AppRole> availableRoles;

    public GroupFormDataDTO(Group group, List<Tenant> availableTenants, List<AppRole> availableRoles) {
        this.group = group;
        this.availableTenants = availableTenants;
        this.availableRoles = availableRoles;
    }
}


/** Group management, ADMIN only except the plain name list the App Builder needs for visibility settings. */
@RestController
@RequestMapping("/api/groups") // Base path for group-related endpoints
@PreAuthorize("hasRole('ADMIN')")
public class GroupController {

    private final GroupService groupService;
    private final TenantService tenantService; // Inject TenantService
    private final AppRoleService appRoleService; // Inject AppRoleService

    @Autowired
    public GroupController(GroupService groupService, TenantService tenantService, AppRoleService appRoleService) {
        this.groupService = groupService;
        this.tenantService = tenantService;
        this.appRoleService = appRoleService;
    }

    // List of names for the group selection in the App Builder - hence for USER too.
    @GetMapping
    @PreAuthorize("hasAnyRole('USER','ADMIN')")
    public ResponseEntity<List<GroupListDTO>> getAllGroups(@RequestParam(required = false) String search) {
        List<Group> groups = groupService.findAllGroups(search);
        List<GroupListDTO> groupDTOs = groups.stream()
                                             .map(GroupListDTO::new)
                                             .collect(Collectors.toList());
        return ResponseEntity.ok(groupDTOs);
    }

    // Endpoint to get data needed for the create/edit form
    @GetMapping("/form-data")
    public ResponseEntity<GroupFormDataDTO> getGroupFormData(@RequestParam(required = false) Long groupId) {
         Optional<Group> groupOptional = Optional.empty();
         if (groupId != null) {
             groupOptional = groupService.findGroupById(groupId);
             if (groupOptional.isEmpty()) {
                  return ResponseEntity.notFound().build(); // Group to edit not found
             }
         }

         List<Tenant> tenants = tenantService.findAllTenants();
         List<AppRole> roles = appRoleService.findAllRoles();

         // Return full group details if editing, otherwise null
         GroupFormDataDTO formData = new GroupFormDataDTO(groupOptional.orElse(null), tenants, roles);
         return ResponseEntity.ok(formData);
    }


    @GetMapping("/{id}")
    public ResponseEntity<Group> getGroupById(@PathVariable Long id) {
        return groupService.findGroupById(id)
                .map(ResponseEntity::ok)
                .orElse(ResponseEntity.notFound().build());
    }

    @PostMapping
    public ResponseEntity<?> createGroup(@Valid @RequestBody Group group) {
         // The request body should contain IDs for tenant and role if applicable
         // e.g., { "name": "...", "description": "...", "tenant": { "id": 1 }, "role": { "id": 2 }, "ssoRole": "...", "rowLevelSecurity": "..." }
         try {
            Group createdGroup = groupService.createGroup(group);
            return new ResponseEntity<>(createdGroup, HttpStatus.CREATED);
        } catch (IllegalArgumentException | jakarta.persistence.EntityNotFoundException e) {
             return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
             return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Error creating group: " + e.getMessage());
        }
    }


    @PutMapping("/{id}")
    public ResponseEntity<?> updateGroup(@PathVariable Long id, @Valid @RequestBody Group groupDetails) {
         // Similar request body structure as create
         try {
            Group updatedGroup = groupService.updateGroup(id, groupDetails);
            return ResponseEntity.ok(updatedGroup);
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (IllegalArgumentException e) {
            return ResponseEntity.badRequest().body(e.getMessage());
        } catch (Exception e) {
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).body("Error updating group: " + e.getMessage());
        }
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<Void> deleteGroup(@PathVariable Long id) {
         try {
            groupService.deleteGroup(id);
            return ResponseEntity.noContent().build(); // Standard response for successful deletion
        } catch (jakarta.persistence.EntityNotFoundException e) {
            return ResponseEntity.notFound().build();
        } catch (Exception e) {
            // Log the exception e
            return ResponseEntity.status(HttpStatus.INTERNAL_SERVER_ERROR).build();
        }
    }

    // Endpoint to validate RLS clause
    @PostMapping("/validate-rls")
    public ResponseEntity<Map<String, Boolean>> validateRls(@RequestBody Map<String, String> payload) {
        String clause = payload.get("clause");
        boolean isValid = groupService.validateRlsClause(clause);
        return ResponseEntity.ok(Map.of("isValid", isValid));
    }
}
