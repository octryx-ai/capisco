package ai.octryx.capisco.conversation.access;

import java.util.Optional;
import java.util.Set;

/**
 * Who reads or writes a conversation, resolved on the server. {@code tenants} empty means every tenant;
 * {@code viaPage} with {@code pageWorkspace} marks a read through a page the viewer may open.
 */
public record ConversationViewer(String username, String address, boolean admin, boolean system,
                                 boolean externalRole, Set<Long> memberWorkspaces, boolean viaPage,
                                 Long pageWorkspace, Optional<Set<Long>> tenants) {

    public ConversationViewer {
        memberWorkspaces = memberWorkspaces == null ? Set.of() : Set.copyOf(memberWorkspaces);
        tenants = tenants == null ? Optional.of(Set.of()) : tenants;
        address = address == null || address.isBlank() ? null : address.trim().toLowerCase(java.util.Locale.ROOT);
    }

    /** A server-side actor working for one workspace and tenant scope, e.g. a module account or a workflow node. */
    public static ConversationViewer actingFor(String username, Long workspaceId, Optional<Set<Long>> tenants) {
        return new ConversationViewer(username, null, false, workspaceId == null, false,
                workspaceId == null ? Set.of() : Set.of(workspaceId), false, null, tenants);
    }
}
