package ai.octryx.capisco.workspace.ownership;

import jakarta.persistence.*;
import java.time.LocalDateTime;

/** A Global object made available to one workspace; only assigned workspaces see and use it. */
@Entity
@Table(name = "workspace_global_assignments",
        uniqueConstraints = @UniqueConstraint(name = "uk_workspace_global_assignment",
                columnNames = {"object_kind", "object_ref", "workspace_id"}))
public class GlobalAssignment {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY) private Long id;
    @Column(name = "object_kind", nullable = false, length = 40) private String objectKind;
    /** The object's id as text, or its target name for connectors. */
    @Column(name = "object_ref", nullable = false, length = 255) private String objectRef;
    @Column(name = "workspace_id", nullable = false) private Long workspaceId;
    @Column(name = "assigned_by", length = 255) private String assignedBy;
    @Column(name = "assigned_at") private LocalDateTime assignedAt;

    public Long getId() { return id; }
    public String getObjectKind() { return objectKind; }
    public String getObjectRef() { return objectRef; }
    public Long getWorkspaceId() { return workspaceId; }
    public String getAssignedBy() { return assignedBy; }
    public LocalDateTime getAssignedAt() { return assignedAt; }
}
