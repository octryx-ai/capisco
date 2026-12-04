package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;

/**
 * Links one subject (role or group) with one permission on a page; ADMIN and owner may always do everything. A
 * permission without any entry stays open (see AppBuilderPageAccessService).
 */
@Entity
@Table(
    name = "appbuilder_page_permission",
    uniqueConstraints = @UniqueConstraint(
        name = "uq_appbuilder_page_permission",
        columnNames = {"page_id", "subject_type", "role_name", "group_id", "permission"}
    ),
    indexes = {
        @Index(name = "idx_appb_page_perm_page", columnList = "page_id"),
        @Index(name = "idx_appb_page_perm_lookup", columnList = "page_id,permission")
    }
)
public class AppBuilderPagePermission {

    public enum SubjectType { ROLE, GROUP }

    public enum Permission { VIEW, EDIT, PUBLISH, DELETE }

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "page_id", nullable = false)
    private Long pageId;

    @Enumerated(EnumType.STRING)
    @Column(name = "subject_type", nullable = false, length = 16)
    private SubjectType subjectType;

    /** Role name without the ROLE_ prefix, e.g. "ADMIN". Only set when subjectType = ROLE. */
    @Column(name = "role_name")
    private String roleName;

    /** Only set when subjectType = GROUP. */
    @Column(name = "group_id")
    private Long groupId;

    @Enumerated(EnumType.STRING)
    @Column(name = "permission", nullable = false, length = 16)
    private Permission permission;

    public AppBuilderPagePermission() {
    }

    public static AppBuilderPagePermission forRole(Long pageId, String roleName, Permission permission) {
        AppBuilderPagePermission p = new AppBuilderPagePermission();
        p.pageId = pageId;
        p.subjectType = SubjectType.ROLE;
        p.roleName = normalizeRole(roleName);
        p.permission = permission;
        return p;
    }

    public static AppBuilderPagePermission forGroup(Long pageId, Long groupId, Permission permission) {
        AppBuilderPagePermission p = new AppBuilderPagePermission();
        p.pageId = pageId;
        p.subjectType = SubjectType.GROUP;
        p.groupId = groupId;
        p.permission = permission;
        return p;
    }

    /** Make role names comparable: without the ROLE_ prefix, upper case. */
    public static String normalizeRole(String role) {
        if (role == null) return null;
        String r = role.trim().toUpperCase();
        return r.startsWith("ROLE_") ? r.substring("ROLE_".length()) : r;
    }

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getPageId() { return pageId; }
    public void setPageId(Long pageId) { this.pageId = pageId; }
    public SubjectType getSubjectType() { return subjectType; }
    public void setSubjectType(SubjectType subjectType) { this.subjectType = subjectType; }
    public String getRoleName() { return roleName; }
    public void setRoleName(String roleName) { this.roleName = normalizeRole(roleName); }
    public Long getGroupId() { return groupId; }
    public void setGroupId(Long groupId) { this.groupId = groupId; }
    public Permission getPermission() { return permission; }
    public void setPermission(Permission permission) { this.permission = permission; }
}
