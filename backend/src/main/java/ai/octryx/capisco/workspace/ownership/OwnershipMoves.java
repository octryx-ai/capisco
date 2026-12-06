package ai.octryx.capisco.workspace.ownership;

import ai.octryx.capisco.audit.service.AuditTrailService;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Moves objects between a workspace and Global and changes which workspaces a Global object is assigned to. Each
 * change is refused while a workspace would lose an object it still uses, and is audited with before and after.
 */
@Service
public class OwnershipMoves {

    private final WorkspaceOwnership ownership;
    private final WorkspaceAccess access;
    private final WorkspaceUsages usages;
    private final WorkspaceReferenceRules references;
    private final AuditTrailService audit;

    public OwnershipMoves(WorkspaceOwnership ownership, WorkspaceAccess access, WorkspaceUsages usages,
                          WorkspaceReferenceRules references, AuditTrailService audit) {
        this.ownership = ownership;
        this.access = access;
        this.usages = usages;
        this.references = references;
        this.audit = audit;
    }

    /** Makes a workspace object Global and assigns it to its former workspace, so nothing stops working. */
    @Transactional
    public Map<String, Object> moveToGlobal(OwnedKind kind, long id) {
        access.requireAdmin("move objects to Global");
        refuseFixedOwner(kind);
        String ref = String.valueOf(id);
        WorkspaceOwnership.Owner owner = existing(kind, ref);
        if (owner.global()) return describe(kind, ref);
        String name = ownership.nameOf(kind, ref);
        if (ownership.nameTaken(kind, name, null, id))
            throw new WorkspaceRuleViolation("nameTaken", "A Global " + kind.label().toLowerCase(Locale.ROOT)
                    + " called \"" + name + "\" already exists");
        ownership.setOwner(kind, id, null);
        ownership.assign(kind, ref, owner.workspaceId(), access.username());
        record("MOVE_TO_GLOBAL", kind, ref, name, "workspace " + label(owner.workspaceId()),
                "Global, assigned to " + label(owner.workspaceId()));
        return describe(kind, ref);
    }

    /** Gives an object to one workspace; refused while another workspace still uses it. */
    @Transactional
    public Map<String, Object> moveToWorkspace(OwnedKind kind, long id, long target) {
        access.requireAdmin("move objects between workspaces");
        refuseFixedOwner(kind);
        String ref = String.valueOf(id);
        WorkspaceOwnership.Owner owner = existing(kind, ref);
        if (Objects.equals(owner.workspaceId(), target)) return describe(kind, ref);
        String name = ownership.nameOf(kind, ref);
        if (ownership.nameTaken(kind, name, target, id))
            throw new WorkspaceRuleViolation("nameTaken", "Workspace " + label(target) + " already has a "
                    + kind.label().toLowerCase(Locale.ROOT) + " called \"" + name + "\"");
        references.requireAllowed(usages.referencesOf(kind, ref), target, kind.label() + " \"" + name + "\"");
        List<Long> losing = new ArrayList<>();
        if (owner.global()) {
            for (Long ws : ownership.assignedTo(kind, ref)) if (ws != target && usages.uses(ws, kind, ref)) losing.add(ws);
        } else if (usages.uses(owner.workspaceId(), kind, ref)) {
            losing.add(owner.workspaceId());
        }
        refuseLosing(kind, name, losing);
        String before = owner.global() ? "Global, assigned to " + labels(ownership.assignedTo(kind, ref))
                : "workspace " + label(owner.workspaceId());
        ownership.setOwner(kind, id, target);
        ownership.dropAssignments(kind, ref);
        record("MOVE_TO_WORKSPACE", kind, ref, name, before, "workspace " + label(target));
        return describe(kind, ref);
    }

    /** Sets the workspaces a Global object is assigned to; a workspace that still uses it cannot be removed. */
    @Transactional
    public Map<String, Object> setAssignments(OwnedKind kind, String ref, Collection<Long> workspaceIds) {
        access.requireAdmin("assign Global objects to workspaces");
        WorkspaceOwnership.Owner owner = existing(kind, ref);
        String name = ownership.nameOf(kind, ref);
        if (!owner.global())
            throw new WorkspaceRuleViolation("notGlobal", kind.label() + " \"" + name
                    + "\" belongs to a workspace; move it to Global before assigning it");
        Set<Long> before = ownership.assignedTo(kind, ref);
        Set<Long> wanted = new TreeSet<>(workspaceIds);
        List<Long> losing = new ArrayList<>();
        for (Long ws : before) if (!wanted.contains(ws) && usages.uses(ws, kind, ref)) losing.add(ws);
        refuseLosing(kind, name, losing);
        for (Long ws : before) if (!wanted.contains(ws)) ownership.unassign(kind, ref, ws);
        for (Long ws : wanted) ownership.assign(kind, ref, ws, access.username());
        if (!before.equals(wanted)) record("ASSIGN", kind, ref, name, "assigned to " + labels(before),
                "assigned to " + labels(wanted));
        return describe(kind, ref);
    }

    /** Owner and assignments of one object, as the UI shows them. */
    public Map<String, Object> describe(OwnedKind kind, String ref) {
        WorkspaceOwnership.Owner owner = existing(kind, ref);
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("kind", kind.name());
        out.put("ref", ref);
        out.put("name", ownership.nameOf(kind, ref));
        out.put("workspaceId", owner.workspaceId());
        out.put("global", owner.global());
        out.put("assignedWorkspaceIds", new ArrayList<>(ownership.assignedTo(kind, ref)));
        return out;
    }

    private WorkspaceOwnership.Owner existing(OwnedKind kind, String ref) {
        return ownership.ownerOf(kind, ref).orElseThrow(() ->
                new jakarta.persistence.EntityNotFoundException(kind.label() + " " + ref + " not found"));
    }

    private void refuseLosing(OwnedKind kind, String name, List<Long> losing) {
        if (!losing.isEmpty())
            throw new WorkspaceRuleViolation("globalInUse", kind.label() + " \"" + name
                    + "\" is still used by " + labels(losing) + "; change those workspaces first");
    }

    private void record(String action, OwnedKind kind, String ref, String name, String before, String after) {
        audit.record(action, "WORKSPACE_" + kind.name(), ref,
                kind.label() + " \"" + name + "\": before " + before + "; after " + after);
    }

    private String label(Long workspaceId) {
        return "\"" + ownership.workspaceName(workspaceId) + "\"";
    }

    private String labels(Collection<Long> workspaceIds) {
        if (workspaceIds.isEmpty()) return "no workspace";
        StringJoiner out = new StringJoiner(", ");
        workspaceIds.forEach(ws -> out.add(label(ws)));
        return out.toString();
    }

    /** An ontology stays with the workspace it describes; staging carries it to another one. */
    private static void refuseFixedOwner(OwnedKind kind) {
        if (!kind.placedByUsage())
            throw new WorkspaceRuleViolation("fixedOwner", kind.label() + " objects stay with their workspace");
    }
}
