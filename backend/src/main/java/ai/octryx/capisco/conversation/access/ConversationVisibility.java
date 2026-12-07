package ai.octryx.capisco.conversation.access;

import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ConversationParticipant;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;

import java.util.List;
import java.util.Objects;

/**
 * The visibility rules of conversations, without I/O. Tenant scope comes first; the team of the owning workspace sees
 * everything, an external participant only public entries, everybody else nothing.
 */
public final class ConversationVisibility {

    private ConversationVisibility() {
    }

    public static ConversationAccess access(ConversationViewer viewer, Conversation conversation,
                                            List<ConversationParticipant> participants) {
        if (viewer == null || conversation == null || !tenantAllows(viewer, conversation.getTenantId())) {
            return ConversationAccess.NONE;
        }
        if (viewer.admin() || viewer.system()) return ConversationAccess.FULL;
        if (!viewer.externalRole() && team(viewer, conversation.getWorkspaceId())) return ConversationAccess.FULL;
        if (viewer.address() != null && participants.stream()
                .anyMatch(p -> p.isExternal() && viewer.address().equalsIgnoreCase(p.getAddress()))) {
            return ConversationAccess.PUBLIC_ONLY;
        }
        return ConversationAccess.NONE;
    }

    /** Entries the access level may see; notes and internal entries never reach PUBLIC_ONLY. */
    public static List<ConversationEntry> visibleEntries(ConversationAccess access, List<ConversationEntry> entries) {
        return switch (access) {
            case FULL -> entries;
            case PUBLIC_ONLY -> entries.stream().filter(ConversationVisibility::isPublic).toList();
            case NONE -> List.of();
        };
    }

    public static boolean isPublic(ConversationEntry entry) {
        return entry.getVisibility() == EntryVisibility.PUBLIC && entry.getKind() != EntryKind.NOTE;
    }

    /** The team writes every kind; an external participant only public received messages. */
    public static boolean canWrite(ConversationAccess access, EntryKind kind, EntryVisibility visibility) {
        return access == ConversationAccess.FULL
                || (access == ConversationAccess.PUBLIC_ONLY && kind == EntryKind.MESSAGE_IN
                && visibility == EntryVisibility.PUBLIC);
    }

    /** Creating a conversation in a workspace and tenant needs the same team rights as reading it fully. */
    public static boolean canCreate(ConversationViewer viewer, Long workspaceId, Long tenantId) {
        if (viewer == null || !tenantAllows(viewer, tenantId)) return false;
        return viewer.admin() || viewer.system() || (!viewer.externalRole() && team(viewer, workspaceId));
    }

    /** Whether the reader works in the workspace as its team (administrators everywhere), outsiders never. */
    public static boolean teamOf(ConversationViewer viewer, Long workspaceId) {
        if (viewer == null) return false;
        return viewer.admin() || viewer.system() || (!viewer.externalRole() && team(viewer, workspaceId));
    }

    static boolean tenantAllows(ConversationViewer viewer, Long tenantId) {
        return viewer.tenants().isEmpty() || (tenantId != null && viewer.tenants().get().contains(tenantId));
    }

    /** Members of the owning workspace, or readers through a page of it; Global conversations belong to administrators. */
    private static boolean team(ConversationViewer viewer, Long workspaceId) {
        if (workspaceId == null) return false;
        return viewer.memberWorkspaces().contains(workspaceId)
                || (viewer.viaPage() && Objects.equals(viewer.pageWorkspace(), workspaceId));
    }
}
