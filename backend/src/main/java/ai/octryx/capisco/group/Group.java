package ai.octryx.capisco.group;

import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.role.AppRole; // Import AppRole
import ai.octryx.capisco.tenant.Tenant; // Import Tenant
import ai.octryx.capisco.user.User;
import org.hibernate.annotations.Formula;
import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.util.HashSet;
import java.util.Set;

@Entity
@Table(name = "app_groups") // Choose a table name, e.g., app_groups
public class Group {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 100)
    @Column(unique = true, nullable = false) // Group names should likely be unique
    private String name;

    @Size(max = 255)
    private String description;

    @ManyToOne(fetch = FetchType.EAGER) // Fetch Tenant eagerly for display
    @JoinColumn(name = "tenant_id") // Foreign key column
    private Tenant tenant;

    @ManyToOne(fetch = FetchType.EAGER) // Fetch Role eagerly for display
    @JoinColumn(name = "role_id") // Foreign key column
    private AppRole role; // Application-specific role assigned to the group

    @Size(max = 100)
    @Column(name = "sso_role")
    private String ssoRole; // Optional: For mapping to external SSO roles

    @Size(max = 1000)
    @Column(name = "row_level_security", length = 1000)
    private String rowLevelSecurity; // Optional: RLS clause

    @ManyToMany(mappedBy = "groups", fetch = FetchType.LAZY)
    @JsonIgnoreProperties("groups") // Avoid infinite recursion during serialization
    private Set<User> users = new HashSet<>();

    /**
     * Member count - read along, not fetched later. The overview shows only the
     * COUNT per group; loading all members for that would mean hundreds of extra
     * queries for hundreds of numbers with hundreds of groups.
     */
    @Formula("(select count(*) from user_groups ug where ug.group_id = id)")
    private int memberCount;

    // Constructors
    public Group() {
    }

    public Group(String name, String description) {
        this.name = name;
        this.description = description;
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Set<User> getUsers() {
        return users;
    }

    public void setUsers(Set<User> users) {
        this.users = users;
    }

    public Tenant getTenant() {
        return tenant;
    }

    public void setTenant(Tenant tenant) {
        this.tenant = tenant;
    }

    public AppRole getRole() {
        return role;
    }

    public void setRole(AppRole role) {
        this.role = role;
    }

    public String getSsoRole() {
        return ssoRole;
    }

    public void setSsoRole(String ssoRole) {
        this.ssoRole = ssoRole;
    }

    public String getRowLevelSecurity() {
        return rowLevelSecurity;
    }

    public void setRowLevelSecurity(String rowLevelSecurity) {
        this.rowLevelSecurity = rowLevelSecurity;
    }

    // Convenience method to get member count
    @Transient // Not persisted, calculated on the fly
    public int getMemberCount() {
        return memberCount;
    }

    // equals and hashCode based on id
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;

        Group group = (Group) o;

        return id != null ? id.equals(group.id) : group.id == null;
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
