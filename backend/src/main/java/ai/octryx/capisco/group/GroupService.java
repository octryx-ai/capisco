package ai.octryx.capisco.group;

import ai.octryx.capisco.role.AppRole; // Import AppRole
import ai.octryx.capisco.role.AppRoleService; // Import AppRoleService
import ai.octryx.capisco.tenant.Tenant; // Import Tenant
import ai.octryx.capisco.tenant.TenantService; // Import TenantService
import jakarta.persistence.EntityNotFoundException;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.data.jpa.domain.Specification;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.List;
import java.util.Optional;

@Service
public class GroupService {

    private final GroupRepository groupRepository;
    private final TenantService tenantService; // Inject TenantService
    private final AppRoleService appRoleService; // Inject AppRoleService

    @Autowired
    public GroupService(GroupRepository groupRepository, TenantService tenantService, AppRoleService appRoleService) {
        this.groupRepository = groupRepository;
        this.tenantService = tenantService;
        this.appRoleService = appRoleService;
    }

    @Transactional(readOnly = true)
    public List<Group> findAllGroups(String searchTerm) {
        Specification<Group> spec = Specification.unrestricted(); // Start with empty spec

        if (StringUtils.hasText(searchTerm)) {
            // Search by name OR description containing the term
             Specification<Group> nameSpec = (root, query, cb) ->
                    cb.like(cb.lower(root.get("name")), "%" + searchTerm.toLowerCase() + "%");
             Specification<Group> descSpec = (root, query, cb) ->
                    cb.like(cb.lower(root.get("description")), "%" + searchTerm.toLowerCase() + "%");
             spec = spec.and(nameSpec.or(descSpec));
        }

        // Add sorting if needed, e.g., by name
        // return groupRepository.findAll(spec, Sort.by("name"));
        return groupRepository.findAll(spec);
    }

    @Transactional(readOnly = true)
    public Optional<Group> findGroupById(Long id) {
        return groupRepository.findById(id);
    }

    @Transactional
    public Group createGroup(Group group) {
        // Validate name uniqueness
        if (groupRepository.existsByName(group.getName())) {
            throw new IllegalArgumentException("Group with name '" + group.getName() + "' already exists.");
        }
        // Validate and set Tenant
        if (group.getTenant() != null && group.getTenant().getId() != null) {
            Tenant tenant = tenantService.findTenantById(group.getTenant().getId())
                .orElseThrow(() -> new EntityNotFoundException("Tenant not found with id: " + group.getTenant().getId()));
            group.setTenant(tenant);
        } else {
            group.setTenant(null); // Ensure tenant is null if no ID provided
        }
        // Validate and set Role
        if (group.getRole() != null && group.getRole().getId() != null) {
            AppRole role = appRoleService.findAllRoles().stream() // Assuming AppRoleService has findById or similar
                .filter(r -> r.getId().equals(group.getRole().getId()))
                .findFirst()
                .orElseThrow(() -> new EntityNotFoundException("Role not found with id: " + group.getRole().getId()));
            group.setRole(role);
        } else {
            group.setRole(null); // Ensure role is null if no ID provided
        }

        // Validate RLS clause if present
        if (StringUtils.hasText(group.getRowLevelSecurity()) && !validateRlsClause(group.getRowLevelSecurity())) {
             throw new IllegalArgumentException("Invalid Row-Level Security clause provided.");
        }

        return groupRepository.save(group);
    }

    @Transactional
    public Group updateGroup(Long id, Group groupDetails) {
        Group existingGroup = groupRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Group not found with id: " + id));

        // Check for name conflict
        Optional<Group> conflictingGroup = groupRepository.findByNameAndIdNot(groupDetails.getName(), id);
        if (conflictingGroup.isPresent()) {
             throw new IllegalArgumentException("Another group with name '" + groupDetails.getName() + "' already exists.");
        }

        // Validate and set Tenant
        if (groupDetails.getTenant() != null && groupDetails.getTenant().getId() != null) {
             Tenant tenant = tenantService.findTenantById(groupDetails.getTenant().getId())
                 .orElseThrow(() -> new EntityNotFoundException("Tenant not found with id: " + groupDetails.getTenant().getId()));
             existingGroup.setTenant(tenant);
        } else {
             existingGroup.setTenant(null);
        }
        // Validate and set Role
        if (groupDetails.getRole() != null && groupDetails.getRole().getId() != null) {
             AppRole role = appRoleService.findAllRoles().stream()
                 .filter(r -> r.getId().equals(groupDetails.getRole().getId()))
                 .findFirst()
                 .orElseThrow(() -> new EntityNotFoundException("Role not found with id: " + groupDetails.getRole().getId()));
             existingGroup.setRole(role);
        } else {
             existingGroup.setRole(null);
        }

        // Validate RLS clause if present
        if (StringUtils.hasText(groupDetails.getRowLevelSecurity()) && !validateRlsClause(groupDetails.getRowLevelSecurity())) {
             throw new IllegalArgumentException("Invalid Row-Level Security clause provided.");
        } else if (!StringUtils.hasText(groupDetails.getRowLevelSecurity())) {
            existingGroup.setRowLevelSecurity(null); // Clear if empty
        } else {
             existingGroup.setRowLevelSecurity(groupDetails.getRowLevelSecurity());
        }

        existingGroup.setName(groupDetails.getName());
        existingGroup.setDescription(groupDetails.getDescription());
        existingGroup.setSsoRole(groupDetails.getSsoRole()); // Update ssoRole

        return groupRepository.save(existingGroup);
    }

    @Transactional
    public void deleteGroup(Long id) {
        Group group = groupRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Group not found with id: " + id));

        // User owns the join table, so members leave first; leaving changes their rights and ends their sessions.
        group.getUsers().forEach(user -> user.leaveGroup(group));

        groupRepository.delete(group);
    }

    /**
     * Validates a Row-Level Security WHERE clause (basic validation).
     * @param whereClause the WHERE clause to validate
     * @return true if potentially valid, false otherwise
     */
    public boolean validateRlsClause(String whereClause) {
        if (whereClause == null) { // Allow null/empty clauses
            return true;
        }
        String trimmedClause = whereClause.trim();
        if (trimmedClause.isEmpty()) {
            return true;
        }

        // Basic security check: Disallow common modification keywords
        String lowered = trimmedClause.toLowerCase();
        boolean containsDangerousKeywords = lowered.contains("delete ") || lowered.contains("update ") ||
                                            lowered.contains("insert ") || lowered.contains("drop ") ||
                                            lowered.contains("alter ") || lowered.contains("truncate ") ||
                                            lowered.contains(";") || lowered.contains("--"); // Basic SQL injection checks

        // Basic syntax check (very rudimentary) - ensure it doesn't start or end improperly
        boolean basicSyntaxCheck = !trimmedClause.startsWith(";") && !trimmedClause.endsWith(";");
        // A more robust check would involve a SQL parser, which is complex.

        return !containsDangerousKeywords && basicSyntaxCheck;
    }
}
