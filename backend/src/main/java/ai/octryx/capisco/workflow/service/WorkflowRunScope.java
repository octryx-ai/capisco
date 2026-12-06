package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.appbuilder.service.AppBuilderPageAccessService;
import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission.Permission;
import ai.octryx.capisco.application.service.ApplicationService;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccessDenied;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import jakarta.persistence.EntityNotFoundException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.util.*;

/**
 * Which workflow a button, action or form may run: from a page, one of the page's workspace or a Global one assigned
 * to it. Without a page, one of a workspace the user sees or a Global one assigned there; an administrator runs any.
 */
@Service
public class WorkflowRunScope {

    /** Request header naming the page a run starts from. */
    public static final String PAGE_HEADER = "X-Capisco-Page";

    private final WorkflowRepository workflows;
    private final WorkspaceOwnership ownership;
    private final WorkspaceAccess access;
    private final AppBuilderPageAccessService pages;
    private final ApplicationService applications;
    private final JdbcTemplate jdbc;

    public WorkflowRunScope(WorkflowRepository workflows, WorkspaceOwnership ownership, WorkspaceAccess access,
                            AppBuilderPageAccessService pages, ApplicationService applications, JdbcTemplate jdbc) {
        this.workflows = workflows;
        this.ownership = ownership;
        this.access = access;
        this.pages = pages;
        this.applications = applications;
        this.jdbc = jdbc;
    }

    /** The workflow a name means for a run from this page (or none), checked as runnable. */
    public Workflow byName(String name, Long pageId) {
        return byName(name, pageId, pageWorkspace(pageId));
    }

    /** For an approved action: the requester could open the page, so its workspace decides without a view check. */
    public Workflow byNameForApprovedAction(String name, Long pageId) {
        return byName(name, pageId, ownership.workspaceOfPage(pageId));
    }

    private Workflow byName(String name, Long pageId, Long workspace) {
        Optional<Long> id = pageId != null
                ? ownership.resolveName(OwnedKind.WORKFLOW, name, workspace)
                : withoutPage(name);
        if (id.isEmpty()) {
            if (!ownership.idsNamed(OwnedKind.WORKFLOW, name).isEmpty()) refuse(name, workspace, pageId);
            throw new EntityNotFoundException("Workflow not found with name: " + name);
        }
        Workflow workflow = workflows.findById(id.get())
                .orElseThrow(() -> new EntityNotFoundException("Workflow not found with name: " + name));
        if (pageId == null) requireRunnable(workflow, null);
        else if (!ownership.usableIn(OwnedKind.WORKFLOW, String.valueOf(workflow.getId()),
                new WorkspaceOwnership.Owner(workflow.getWorkspaceId()), workspace)) refuse(name, workspace, pageId);
        return workflow;
    }

    /** Refuses a run of the workflow with this id; an unknown id is left to the caller. */
    public void requireRunnable(long workflowId, Long pageId) {
        workflows.findById(workflowId).ifPresent(w -> requireRunnable(w, pageId));
    }

    /** Refuses a run of this workflow from this page (or none) that the workspace rules do not allow. */
    public void requireRunnable(Workflow workflow, Long pageId) {
        String ref = String.valueOf(workflow.getId());
        WorkspaceOwnership.Owner owner = new WorkspaceOwnership.Owner(workflow.getWorkspaceId());
        if (pageId != null) {
            Long workspace = pageWorkspace(pageId);
            if (!ownership.usableIn(OwnedKind.WORKFLOW, ref, owner, workspace))
                refuse(workflow.getName(), workspace, pageId);
            return;
        }
        if (access.isAdmin()) return;
        Set<Long> seen = visibleWorkspaces();
        boolean allowed = owner.global()
                ? ownership.assignedTo(OwnedKind.WORKFLOW, ref).stream().anyMatch(seen::contains)
                : seen.contains(owner.workspaceId());
        if (!allowed) throw new WorkspaceAccessDenied("Workflow \"" + workflow.getName()
                + "\" is not available in any workspace you use");
    }

    /** Whether a workflow of this owner may run from a page of {@code pageWorkspace}. */
    public boolean usableFromPage(long workflowId, Long owner, Long pageWorkspace) {
        return ownership.usableIn(OwnedKind.WORKFLOW, String.valueOf(workflowId), new WorkspaceOwnership.Owner(owner),
                pageWorkspace);
    }

    /** The workspace of a page the user may open; a page they may not open is refused. */
    public Long pageWorkspace(Long pageId) {
        if (pageId == null) return null;
        if (!pages.can(pageId, Permission.VIEW)) throw new WorkspaceAccessDenied("Page " + pageId + " is not open to you");
        return ownership.workspaceOfPage(pageId);
    }

    /** Parses the page header; anything but a positive number counts as no page. */
    public static Long pageOf(String header) {
        if (header == null || header.isBlank()) return null;
        try {
            long id = Long.parseLong(header.trim());
            return id > 0 ? id : null;
        } catch (NumberFormatException notANumber) {
            return null;
        }
    }

    private Optional<Long> withoutPage(String name) {
        List<Long> all = ownership.idsNamed(OwnedKind.WORKFLOW, name);
        if (all.size() <= 1) return all.stream().findFirst();
        Set<Long> seen = access.isAdmin() ? null : visibleWorkspaces();
        List<Long> candidates = new ArrayList<>();
        for (Long id : all) {
            Long owner = ownership.ownerOf(OwnedKind.WORKFLOW, String.valueOf(id))
                    .map(WorkspaceOwnership.Owner::workspaceId).orElse(null);
            if (owner == null || seen == null || seen.contains(owner)) candidates.add(id);
        }
        if (candidates.size() == 1) return Optional.of(candidates.get(0));
        throw new IllegalArgumentException("Several workflows are called \"" + name
                + "\"; start it from a page so its workspace decides");
    }

    private Set<Long> visibleWorkspaces() {
        Set<String> roles = new HashSet<>(pages.currentRoles());
        Set<Long> apps = new HashSet<>();
        for (Map<String, Object> app : applications.getApplicationsForRoles(roles))
            apps.add(((Number) app.get("id")).longValue());
        Set<Long> out = new TreeSet<>();
        if (apps.isEmpty()) return out;
        for (Map<String, Object> row : jdbc.queryForList("SELECT workspace_id, application_id FROM workspace_applications"))
            if (apps.contains(((Number) row.get("application_id")).longValue()))
                out.add(((Number) row.get("workspace_id")).longValue());
        return out;
    }

    private void refuse(String name, Long workspace, Long pageId) {
        throw new WorkspaceAccessDenied("Workflow \"" + name + "\" may not run from page " + pageId
                + ": it is neither part of workspace \"" + ownership.workspaceName(workspace)
                + "\" nor a Global workflow assigned to it");
    }
}
