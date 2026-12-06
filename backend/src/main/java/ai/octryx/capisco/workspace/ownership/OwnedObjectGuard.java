package ai.octryx.capisco.workspace.ownership;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;

/**
 * The checks every save of an owned object passes: who may build there, a name unique per owner, references only to
 * allowed objects, and no removal of a Global object a workspace still uses.
 */
@Service
public class OwnedObjectGuard {

    private final WorkspaceAccess access;
    private final WorkspaceOwnership ownership;
    private final WorkspaceReferenceRules references;
    private final WorkspaceUsages usages;

    public OwnedObjectGuard(WorkspaceAccess access, WorkspaceOwnership ownership, WorkspaceReferenceRules references,
                            WorkspaceUsages usages) {
        this.access = access;
        this.ownership = ownership;
        this.references = references;
        this.usages = usages;
    }

    /** The owner of a new object (null = Global) after checking access, name and references. */
    public Long ownerForNew(OwnedKind kind, String name, Long wishedWorkspace, boolean global,
                            Collection<ReferenceScanner.Reference> refs) {
        return ownerForNew(kind, name, wishedWorkspace, global, refs, false);
    }

    /** As above; {@code replacing} allows the name to exist when the caller overwrites that object. */
    public Long ownerForNew(OwnedKind kind, String name, Long wishedWorkspace, boolean global,
                            Collection<ReferenceScanner.Reference> refs, boolean replacing) {
        Long owner = access.chooseWorkspace(wishedWorkspace, global, kind.label().toLowerCase(java.util.Locale.ROOT));
        if (!replacing) requireFreeName(kind, name, owner, null);
        references.requireAllowed(refs, owner, kind.label() + " \"" + name + "\"");
        return owner;
    }

    /** Checks a save of an existing object; its owner stays as stored. */
    public void checkUpdate(OwnedKind kind, long id, Long owner, String name, Collection<ReferenceScanner.Reference> refs) {
        access.requireBuild(owner, kind.label().toLowerCase(java.util.Locale.ROOT) + " \"" + name + "\"");
        requireFreeName(kind, name, owner, id);
        references.requireAllowed(refs, owner, kind.label() + " \"" + name + "\"");
    }

    /** True when the user builds in the owning workspace: its definition is theirs to read, whatever its access list. */
    public boolean buildsIn(Long owner) {
        return owner != null && access.canBuildIn(owner);
    }

    /** Builders read only their workspaces' objects and the Global ones assigned to them. */
    public void checkRead(OwnedKind kind, long id, Long owner) {
        if (access.isAdmin() || !access.isBuilder()) return;
        java.util.Set<Long> mine = access.builderWorkspaces();
        boolean visible = owner != null ? mine.contains(owner)
                : ownership.assignedTo(kind, String.valueOf(id)).stream().anyMatch(mine::contains);
        if (!visible) throw new WorkspaceAccessDenied(kind.label() + " " + id + " is not available in your workspaces");
    }

    /** Checks a change that keeps content and name (publish, switch on or off). */
    public void checkChange(Long owner, String what) {
        access.requireBuild(owner, what);
    }

    /** Checks a delete: access, and a Global object must not be in use by any assigned workspace. */
    public void checkDelete(OwnedKind kind, long id, Long owner, String name) {
        access.requireBuild(owner, kind.label().toLowerCase(java.util.Locale.ROOT) + " \"" + name + "\"");
        if (owner != null) return;
        String ref = String.valueOf(id);
        List<String> using = workspacesUsing(kind, ref);
        if (!using.isEmpty())
            throw new WorkspaceRuleViolation("globalInUse", kind.label() + " \"" + name
                    + "\" is still used by workspace " + String.join(", ", using) + "; it cannot be removed");
        ownership.dropAssignments(kind, ref);
    }

    /** Names of the assigned workspaces that still use a Global object. */
    public List<String> workspacesUsing(OwnedKind kind, String ref) {
        List<String> out = new ArrayList<>();
        for (Long ws : ownership.assignedTo(kind, ref))
            if (usages.uses(ws, kind, ref)) out.add("\"" + ownership.workspaceName(ws) + "\"");
        return out;
    }

    private void requireFreeName(OwnedKind kind, String name, Long owner, Long exceptId) {
        if (kind.ownable() && ownership.nameTaken(kind, name, owner, exceptId))
            throw new WorkspaceRuleViolation("nameTaken", "A " + kind.label().toLowerCase(java.util.Locale.ROOT)
                    + " called \"" + name + "\" already exists in "
                    + (owner == null ? "Global" : "workspace \"" + ownership.workspaceName(owner) + "\""));
    }
}
