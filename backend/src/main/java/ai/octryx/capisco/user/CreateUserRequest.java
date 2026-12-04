package ai.octryx.capisco.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Set;
import ai.octryx.capisco.group.GroupDto;

// DTO for creating a new user
public class CreateUserRequest {
    @NotBlank
    @Size(max = 50)
    private String username;

    @NotBlank
    @Email
    @Size(max = 120)
    private String email;

    @NotBlank
    @Size(min = 6, max = 40)
    private String password;

    @Size(max = 50)
    private String firstName;

    @Size(max = 50)
    private String lastName;

    // Change from String to Set<String>
    private Set<String> roles;

    // Add groups support
    private Set<GroupDto> groups;

    private boolean isActive = true;

    /**
     * The tenant ASSIGNMENT: the id of a tenant, or null for none. This is
     * what decides which data the new user sees.
     */
    private Long assignedTenantId;

    /**
     * The tenant MARKER: the label the user's actions are recorded under. It
     * grants no access - see {@link User#getTenantMarker()}.
     */
    @Size(max = 100)
    private String tenantMarker;

    /** Whether the caller used the old, ambiguous name - see {@link #setTenantId(String)}. */
    private boolean ambiguousTenantIdSent;

    // Getters and Setters
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public String getPassword() { return password; }
    public void setPassword(String password) { this.password = password; }
    public String getFirstName() { return firstName; }
    public void setFirstName(String firstName) { this.firstName = firstName; }
    public String getLastName() { return lastName; }
    public void setLastName(String lastName) { this.lastName = lastName; }
    
    // Update getter/setter for roles collection
    public Set<String> getRoles() { return roles; }
    public void setRoles(Set<String> roles) { this.roles = roles; }
    
    // Add getter/setter for groups
    public Set<GroupDto> getGroups() { return groups; }
    public void setGroups(Set<GroupDto> groups) { this.groups = groups; }
    
    public boolean isActive() { return isActive; }
    public void setActive(boolean active) { isActive = active; }

    public Long getAssignedTenantId() { return assignedTenantId; }
    public void setAssignedTenantId(Long assignedTenantId) { this.assignedTenantId = assignedTenantId; }

    public String getTenantMarker() { return tenantMarker; }
    public void setTenantMarker(String tenantMarker) { this.tenantMarker = tenantMarker; }

    /**
     * The old, ambiguous name is refused instead of silently ignored - see
     * {@link UpdateUserRequest#setTenantId(String)}.
     */
    public void setTenantId(String tenantId) {
        this.ambiguousTenantIdSent = true;
    }

    public boolean isAmbiguousTenantIdSent() { return ambiguousTenantIdSent; }
}
