package ai.octryx.capisco.user;

import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.util.Set;
import ai.octryx.capisco.group.GroupDto;

// DTO for updating an existing user
public class UpdateUserRequest {
    @NotBlank
    @Size(max = 50)
    private String username;

    @NotBlank
    @Email
    @Size(max = 120)
    private String email;

    @Size(max = 50)
    private String firstName;

    @Size(max = 50)
    private String lastName;

    // Change from String to Set<String>
    private Set<String> roles;

    // Add groups support
    private Set<GroupDto> groups;

    /**
     * The tenant ASSIGNMENT: the id of a tenant, or null to remove it. This is
     * what decides which data the user sees.
     */
    private Long assignedTenantId;

    /**
     * The tenant MARKER: the label the user's actions are recorded under. It
     * grants no access - see {@link User#getTenantMarker()}.
     */
    @Size(max = 100)
    private String tenantMarker;

    /**
     * Whether the caller sent the field at all: absent keeps what is stored, null removes it.
     * Jackson calls a setter only for a property present in the body.
     */
    private boolean assignedTenantIdSent;
    private boolean tenantMarkerSent;
    private boolean ambiguousTenantIdSent;

    // Getters and Setters
    public String getUsername() { return username; }
    public void setUsername(String username) { this.username = username; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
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

    public Long getAssignedTenantId() { return assignedTenantId; }

    public void setAssignedTenantId(Long assignedTenantId) {
        this.assignedTenantId = assignedTenantId;
        this.assignedTenantIdSent = true;
    }

    public boolean isAssignedTenantIdSent() { return assignedTenantIdSent; }

    public String getTenantMarker() { return tenantMarker; }

    public void setTenantMarker(String tenantMarker) {
        this.tenantMarker = tenantMarker;
        this.tenantMarkerSent = true;
    }

    public boolean isTenantMarkerSent() { return tenantMarkerSent; }

    /** The old, ambiguous "tenantId" is recorded here and refused by {@link UserService} with a clear message. */
    public void setTenantId(String tenantId) {
        this.ambiguousTenantIdSent = true;
    }

    public boolean isAmbiguousTenantIdSent() { return ambiguousTenantIdSent; }

    /** The ambiguous name "tenantId" - see {@link #setTenantId(String)}. */
    public static final String AMBIGUOUS_TENANT_ID =
            "\"tenantId\" is ambiguous and not accepted: use \"assignedTenantId\" for the"
                    + " tenant assignment (which data the user sees) or \"tenantMarker\" for the"
                    + " label their actions are recorded under.";
}
