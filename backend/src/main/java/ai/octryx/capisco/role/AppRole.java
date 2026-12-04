package ai.octryx.capisco.role;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

@Entity
@Table(name = "app_roles") // Table for application-specific roles (distinct from user auth roles)
public class AppRole {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 50)
    @Column(unique = true, nullable = false)
    private String roleName; // e.g., "DATA_VIEWER", "TENANT_ADMIN"

    @Size(max = 255)
    private String description;

    /**
     * Whether the role is meant for a technical account: {@code SYSTEM} lifts the tenant separation, so pick lists warn about it.
     * Nullable {@code Boolean}, as the column is added to existing rows.
     */
    @Column(name = "technical")
    private Boolean technical = Boolean.FALSE;

    // Constructors
    public AppRole() {
    }

    public AppRole(String roleName, String description) {
        this.roleName = roleName;
        this.description = description;
    }

    public AppRole(String roleName, String description, boolean technical) {
        this(roleName, description);
        this.technical = technical;
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getRoleName() {
        return roleName;
    }

    public void setRoleName(String roleName) {
        this.roleName = roleName;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    /** Never {@code null}: a role without a value is an ordinary one. */
    public boolean isTechnical() {
        return Boolean.TRUE.equals(technical);
    }

    public void setTechnical(Boolean technical) {
        this.technical = Boolean.TRUE.equals(technical);
    }

    /**
     * Equality by id, and only when there is one; until the database assigns an id a role equals only itself. Otherwise
     * two unsaved roles would collapse into one inside a {@code Set}.
     */
    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (o == null || getClass() != o.getClass()) return false;
        AppRole appRole = (AppRole) o;
        return id != null && id.equals(appRole.id);
    }

    @Override
    public int hashCode() {
        return id != null ? id.hashCode() : 0;
    }
}
