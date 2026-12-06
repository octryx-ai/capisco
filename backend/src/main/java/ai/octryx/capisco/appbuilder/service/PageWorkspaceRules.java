package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.workspace.ownership.ReferenceScanner;
import ai.octryx.capisco.workspace.ownership.WorkspaceAccess;
import ai.octryx.capisco.workspace.ownership.WorkspaceOwnership;
import ai.octryx.capisco.workspace.ownership.WorkspaceReferenceRules;
import org.springframework.stereotype.Service;

import java.util.List;

/**
 * Pages follow their application's workspace: a layout may name only objects of that workspace or Global objects
 * assigned to it, and builders create or move pages only within their workspaces.
 */
@Service
public class PageWorkspaceRules {

    private final WorkspaceOwnership ownership;
    private final WorkspaceReferenceRules references;
    private final WorkspaceAccess access;

    public PageWorkspaceRules(WorkspaceOwnership ownership, WorkspaceReferenceRules references, WorkspaceAccess access) {
        this.ownership = ownership;
        this.references = references;
        this.access = access;
    }

    /** Sentences naming the objects a layout may not use on this page; empty when all are allowed. */
    public List<String> layoutProblems(Long pageId, String layout) {
        return references.violations(ReferenceScanner.inLayout(layout), ownership.workspaceOfPage(pageId));
    }

    /** The message for refused layout references. */
    public String layoutMessage(Long pageId, List<String> problems) {
        Long workspace = ownership.workspaceOfPage(pageId);
        String place = workspace == null ? "Global objects"
                : "objects of workspace \"" + ownership.workspaceName(workspace) + "\" or Global objects assigned to it";
        return "This page may only use " + place + ". " + String.join(" ", problems);
    }

    /** A builder creates pages only in applications of a workspace they build in. */
    public void checkCreate(Long applicationId) {
        if (access.isAdmin()) return;
        access.requireBuild(ownership.workspaceOfApplication(applicationId), "a page in this application");
    }

    /** Moving a page to another application: allowed where the user builds, and its layout must fit there. */
    public void checkMove(Long applicationId, String currentLayout) {
        Long target = ownership.workspaceOfApplication(applicationId);
        if (!access.isAdmin()) access.requireBuild(target, "a page in this application");
        references.requireAllowed(ReferenceScanner.inLayout(currentLayout), target, "The moved page");
    }
}
