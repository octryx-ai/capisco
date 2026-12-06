package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.GrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Component;

import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Whether the signed-in user is an approver of a request and belongs to its workflow's workspace: an owner or
 * builder, or a user of one of its applications. A Global workflow needs an approver role named on the node.
 */
@Component
public class ApprovalMembership {

    private static final ObjectMapper JSON = new ObjectMapper();

    private final WorkspaceOwnership ownership;
    private final WorkspaceAccess access;
    private final ApplicationService applications;
    private final JdbcTemplate jdbc;

    public ApprovalMembership(WorkspaceOwnership ownership, WorkspaceAccess access, ApplicationService applications,
                              JdbcTemplate jdbc) {
        this.ownership = ownership;
        this.access = access;
        this.applications = applications;
        this.jdbc = jdbc;
    }

    public boolean belongs(WorkflowApproval approval) {
        if (access.isAdmin()) return true;
        Set<String> roles = roles();
        List<String> required = requiredRoles(approval);
        if (!required.isEmpty() && required.stream().noneMatch(roles::contains)) return false;
        Long workspace = approval.getWorkflowId() == null ? null
                : ownership.ownerOf(OwnedKind.WORKFLOW, String.valueOf(approval.getWorkflowId()))
                        .map(WorkspaceOwnership.Owner::workspaceId).orElse(null);
        if (workspace == null) return !required.isEmpty();
        return access.builderWorkspaces().contains(workspace) || opensAnApplicationOf(workspace, roles);
    }

    private boolean opensAnApplicationOf(Long workspace, Set<String> roles) {
        Set<Long> mine = new HashSet<>();
        for (var app : applications.getApplicationsForRoles(roles)) mine.add(((Number) app.get("id")).longValue());
        if (mine.isEmpty()) return false;
        return jdbc.queryForList("SELECT application_id FROM workspace_applications WHERE workspace_id = ?",
                Long.class, workspace).stream().anyMatch(mine::contains);
    }

    private static Set<String> roles() {
        var auth = SecurityContextHolder.getContext().getAuthentication();
        Set<String> out = new HashSet<>();
        if (auth == null) return out;
        for (GrantedAuthority a : auth.getAuthorities()) out.add(a.getAuthority().replaceFirst("^ROLE_", ""));
        return out;
    }

    private static List<String> requiredRoles(WorkflowApproval approval) {
        String raw = approval.getRequiredRoles();
        if (raw == null || raw.isBlank()) return List.of();
        try {
            return JSON.readValue(raw, new TypeReference<List<String>>() {});
        } catch (Exception unreadable) {
            return List.of("\u0000");
        }
    }
}
