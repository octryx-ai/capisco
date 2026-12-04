package ai.octryx.capisco.user;

import java.time.LocalDateTime;
import java.util.Set;
import java.util.stream.Collectors;
import ai.octryx.capisco.group.GroupDto;

// DTO to represent User data sent to the frontend (without password)
public class UserDto {
    private Long id;
    private String username;
    private String email;
    private String firstName;
    private String lastName;
    private boolean isActive;
    private LocalDateTime lastLogin;
    private Set<String> roles;
    private Set<GroupDto> groups;

    /**
     * The tenant ASSIGNMENT - which tenant's data this user sees (that tenant
     * and everything below it). Null means: no assignment, and for a user
     * without the ADMIN role that means no tenant-scoped data at all.
     */
    private Long assignedTenantId;

    /** Name of the assigned tenant, so a list does not have to resolve the id. */
    private String assignedTenantName;

    /** The tenant marker: the label the user's actions are recorded under; it grants nothing. */
    private String tenantMarker;

    // Constructor to map from User entity
    public UserDto(User user) {
        this.id = user.getId();
        this.username = user.getUsername();
        this.email = user.getEmail();
        this.firstName = user.getFirstName();
        this.lastName = user.getLastName();
        this.isActive = user.isActive();
        this.lastLogin = user.getLastLogin();
        this.roles = user.getRoles();
        this.groups = user.getGroups() != null ?
            user.getGroups().stream().map(GroupDto::new).collect(Collectors.toSet()) :
            Set.of();
        this.assignedTenantId = user.getAssignedTenantId();
        this.assignedTenantName = user.getAssignedTenant() != null ? user.getAssignedTenant().getName() : null;
        this.tenantMarker = user.getTenantMarker();
    }

    // Getters (and potentially setters if needed, though usually DTOs are immutable)
    public Long getId() { return id; }
    public String getUsername() { return username; }
    public String getEmail() { return email; }
    public String getFirstName() { return firstName; }
    public String getLastName() { return lastName; }
    public boolean isActive() { return isActive; }
    public LocalDateTime getLastLogin() { return lastLogin; }
    public Set<String> getRoles() { return roles; }
    public Set<GroupDto> getGroups() { return groups; }
    public Long getAssignedTenantId() { return assignedTenantId; }
    public String getAssignedTenantName() { return assignedTenantName; }
    public String getTenantMarker() { return tenantMarker; }
}
