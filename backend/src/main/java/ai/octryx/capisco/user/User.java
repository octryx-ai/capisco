package ai.octryx.capisco.user;

import jakarta.persistence.*;
import jakarta.validation.constraints.Email;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import java.time.LocalDateTime;
import java.util.HashSet;
import java.util.Set;
import com.fasterxml.jackson.annotation.JsonIgnoreProperties;
import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.tenant.Tenant;

@Entity
@Table(name = "app_users",
       uniqueConstraints = {
           @UniqueConstraint(columnNames = "username"),
           @UniqueConstraint(columnNames = "email")
       })
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 50)
    private String username;

    @NotBlank
    @Size(max = 120)
    @Email
    private String email;

    @NotBlank
    @Size(max = 120)
    private String password;

    @Size(max = 50)
    private String firstName;

    @Size(max = 50)
    private String lastName;

    private boolean isActive = true;

    private LocalDateTime lastLogin;

    /** Set while the password is admin-known (bootstrap, set or reset); cleared when the user changes it. */
    @Column(name = "must_change_password", nullable = false,
            columnDefinition = "boolean not null default false")
    private boolean mustChangePassword = false;

    /**
     * Version of the sign-in credentials carried by every token; a token with another value is refused.
     * Raised on password, activation, role or group changes, so earlier sessions end at once.
     */
    @Column(name = "token_version", nullable = false,
            columnDefinition = "bigint not null default 0")
    private long tokenVersion = 0;

    /** Failed password sign-ins since the last success or lockout (see auth/LoginGuard). */
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "failed_login_attempts", nullable = false, columnDefinition = "integer not null default 0")
    private int failedLoginAttempts = 0;

    /** Until when password sign-ins are refused after too many failures; null when not locked. */
    @com.fasterxml.jackson.annotation.JsonIgnore
    @Column(name = "locked_until")
    private LocalDateTime lockedUntil;

    @ElementCollection(fetch = FetchType.EAGER)
    @CollectionTable(name = "user_roles", joinColumns = @JoinColumn(name = "user_id"))
    @Column(name = "role")
    private Set<String> roles = new HashSet<>();

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "user_groups",
               joinColumns = @JoinColumn(name = "user_id"),
               inverseJoinColumns = @JoinColumn(name = "group_id"))
    @JsonIgnoreProperties("users")
    private Set<Group> groups = new HashSet<>();

    /**
     * The tenant assignment - this is the separation: the user sees this tenant and every tenant below it.
     * Not the {@link #tenantMarker}; it sits on tenant_ref_id because the old varchar tenant_id holds the marker.
     */
    @ManyToOne(fetch = FetchType.EAGER) // as with Group: the tenant is displayed almost always
    @JoinColumn(name = "tenant_ref_id")
    @JsonIgnoreProperties({"propertyValues", "hibernateLazyInitializer", "handler"})
    private Tenant assignedTenant;

    @Column(name = "external_id")
    private String externalId;

    /** The tenant marker: the JWT "tenant" claim labelling audit, approvals and events, never an authorisation. */
    @Size(max = 100)
    @Column(name = "tenant_id")
    private String tenantMarker;

    @Column(name = "login_provider")
    private String loginProvider;

    public User() {
    }

    public User(String username, String email, String password) {
        this.username = username;
        this.email = email;
        this.password = password;
        this.isActive = true;
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getUsername() {
        return username;
    }

    public void setUsername(String username) {
        this.username = username;
    }

    public String getEmail() {
        return email;
    }

    public void setEmail(String email) {
        this.email = email;
    }

    public String getPassword() {
        return password;
    }

    public void setPassword(String password) {
        this.password = password;
    }

    public String getFirstName() {
        return firstName;
    }

    public void setFirstName(String firstName) {
        this.firstName = firstName;
    }

    public String getLastName() {
        return lastName;
    }

    public void setLastName(String lastName) {
        this.lastName = lastName;
    }

    public boolean isActive() {
        return isActive;
    }

    public void setActive(boolean active) {
        isActive = active;
    }

    public LocalDateTime getLastLogin() {
        return lastLogin;
    }

    public void setLastLogin(LocalDateTime lastLogin) {
        this.lastLogin = lastLogin;
    }

    public Set<String> getRoles() {
        return roles;
    }

    /** Sets the roles; a real change on a stored user ends every session issued so far. */
    public void setRoles(Set<String> roles) {
        if (id != null && !sameRoles(this.roles, roles)) {
            revokeSessions();
        }
        this.roles = roles;
    }

    private static boolean sameRoles(Set<String> a, Set<String> b) {
        return new HashSet<>(a == null ? Set.of() : a).equals(new HashSet<>(b == null ? Set.of() : b));
    }

    public Set<Group> getGroups() {
        return groups;
    }

    /** Sets the group memberships; groups carry rights, so a real change ends every session issued so far. */
    public void setGroups(Set<Group> groups) {
        if (id != null && !groupIds(this.groups).equals(groupIds(groups))) {
            revokeSessions();
        }
        this.groups = groups;
    }

    /** Leaves one group (the group is deleted); ends the sessions issued so far. */
    public void leaveGroup(Group group) {
        if (groups != null && groups.remove(group) && id != null) {
            revokeSessions();
        }
    }

    private static Set<Object> groupIds(Set<Group> groups) {
        Set<Object> ids = new HashSet<>();
        if (groups != null) {
            for (Group g : groups) {
                ids.add(g == null ? null : g.getId() != null ? g.getId() : g);
            }
        }
        return ids;
    }

    /** The tenant the user is assigned to - the separation. See the field. */
    public Tenant getAssignedTenant() {
        return assignedTenant;
    }

    public void setAssignedTenant(Tenant assignedTenant) {
        this.assignedTenant = assignedTenant;
    }

    /** Convenient access to the id of the assigned tenant, null without an assignment. */
    @Transient
    public Long getAssignedTenantId() {
        return assignedTenant != null ? assignedTenant.getId() : null;
    }

    public String getExternalId() {
        return externalId;
    }

    public void setExternalId(String externalId) {
        this.externalId = externalId;
    }

    public String getLoginProvider() {
        return loginProvider;
    }

    /** The label the user's actions are recorded under - no authorisation. See the field. */
    public String getTenantMarker() {
        return tenantMarker;
    }

    public void setTenantMarker(String tenantMarker) {
        this.tenantMarker = tenantMarker;
    }

    public void setLoginProvider(String loginProvider) {
        this.loginProvider = loginProvider;
    }

    public long getTokenVersion() {
        return tokenVersion;
    }

    public void setTokenVersion(long tokenVersion) {
        this.tokenVersion = tokenVersion;
    }

    /** What a token has to carry to count as current; the id keeps a deleted user's token from a namesake. */
    public String sessionStamp() {
        return id + ":" + tokenVersion;
    }

    public int getFailedLoginAttempts() {
        return failedLoginAttempts;
    }

    public void setFailedLoginAttempts(int failedLoginAttempts) {
        this.failedLoginAttempts = failedLoginAttempts;
    }

    public LocalDateTime getLockedUntil() {
        return lockedUntil;
    }

    public void setLockedUntil(LocalDateTime lockedUntil) {
        this.lockedUntil = lockedUntil;
    }

    /** Ends every session issued so far (see {@link #tokenVersion}). */
    public void revokeSessions() {
        this.tokenVersion++;
    }

    public boolean isMustChangePassword() {
        return mustChangePassword;
    }

    public void setMustChangePassword(boolean mustChangePassword) {
        this.mustChangePassword = mustChangePassword;
    }
}
