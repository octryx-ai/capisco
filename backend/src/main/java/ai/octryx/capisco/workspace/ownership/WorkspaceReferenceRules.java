package ai.octryx.capisco.workspace.ownership;

import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

/**
 * An object may reference only objects of its own workspace or Global objects assigned to that workspace. Unknown
 * references are left to the other checks; only references that exist elsewhere are refused.
 */
@Service
public class WorkspaceReferenceRules {

    private final WorkspaceOwnership ownership;

    public WorkspaceReferenceRules(WorkspaceOwnership ownership) { this.ownership = ownership; }

    /** One sentence per refused reference; empty when every reference is allowed. */
    public List<String> violations(Collection<ReferenceScanner.Reference> references, Long workspaceId) {
        List<String> out = new ArrayList<>();
        for (ReferenceScanner.Reference ref : references) {
            problem(ref, workspaceId).ifPresent(p -> { if (!out.contains(p)) out.add(p); });
        }
        return out;
    }

    /** Throws a {@link WorkspaceRuleViolation} naming every refused reference. */
    public void requireAllowed(Collection<ReferenceScanner.Reference> references, Long workspaceId, String holder) {
        List<String> problems = violations(references, workspaceId);
        if (problems.isEmpty()) return;
        String place = workspaceId == null ? "Global objects" : "objects of workspace \""
                + ownership.workspaceName(workspaceId) + "\" or Global objects assigned to it";
        throw new WorkspaceRuleViolation("foreignReference",
                holder + " may only use " + place + ". " + String.join(" ", problems));
    }

    /** Why a reference is refused; empty when it is allowed or points at nothing known. */
    public Optional<String> problem(ReferenceScanner.Reference ref, Long workspaceId) {
        OwnedKind kind = ref.kind();
        if (ref.byName()) {
            if (ownership.resolveName(kind, ref.value(), workspaceId).isPresent()) return Optional.empty();
            List<Long> elsewhere = ownership.idsNamed(kind, ref.value());
            if (elsewhere.isEmpty()) return Optional.empty();
            return Optional.of(describe(kind, String.valueOf(elsewhere.get(0)), ref.value(), workspaceId));
        }
        Optional<WorkspaceOwnership.Owner> owner = ownership.ownerOf(kind, ref.value());
        if (owner.isEmpty() || ownership.usableIn(kind, ref.value(), owner.get(), workspaceId)) return Optional.empty();
        return Optional.of(describe(kind, ref.value(), ownership.nameOf(kind, ref.value()), workspaceId));
    }

    private String describe(OwnedKind kind, String ref, String name, Long workspaceId) {
        WorkspaceOwnership.Owner owner = ownership.ownerOf(kind, ref).orElse(WorkspaceOwnership.Owner.GLOBAL);
        if (owner.global())
            return kind.label() + " \"" + name + "\" is Global and not assigned to workspace \""
                    + ownership.workspaceName(workspaceId) + "\".";
        return kind.label() + " \"" + name + "\" belongs to workspace \""
                + ownership.workspaceName(owner.workspaceId()) + "\".";
    }
}
