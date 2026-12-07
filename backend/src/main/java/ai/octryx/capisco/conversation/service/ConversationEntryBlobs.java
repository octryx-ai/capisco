package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.blob.BlobOwnerPolicy;
import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Objects;
import java.util.Optional;

/**
 * Files of conversation entries follow the entry: the team reads all, an external participant only files of public
 * entries. The team attaches to any entry, an external participant only to their own public message.
 */
@Component
public class ConversationEntryBlobs implements BlobOwnerPolicy {

    public static final String KIND = "conversation-entry";

    private final ConversationEntryRepository entries;
    private final ConversationRepository conversations;
    private final ConversationStore store;
    private final ConversationViewers viewers;

    public ConversationEntryBlobs(ConversationEntryRepository entries, ConversationRepository conversations,
                                  ConversationStore store, ConversationViewers viewers) {
        this.entries = entries;
        this.conversations = conversations;
        this.store = store;
        this.viewers = viewers;
    }

    @Override
    public String kind() {
        return KIND;
    }

    @Override
    public boolean canRead(String ownerRef, Long pageId) {
        return access(ownerRef, pageId).filter(a -> a.access() != ConversationAccess.NONE
                && !ConversationVisibility.visibleEntries(a.access(), List.of(a.entry())).isEmpty()).isPresent();
    }

    @Override
    public boolean canWrite(String ownerRef, Long pageId) {
        return access(ownerRef, pageId).filter(a -> a.access() == ConversationAccess.FULL
                || (a.access() == ConversationAccess.PUBLIC_ONLY && ConversationVisibility.isPublic(a.entry())
                && Objects.equals(a.username(), a.entry().getAuthorUsername()))).isPresent();
    }

    @Override
    public Long tenantOf(String ownerRef) {
        return entries.findByEntryUid(ownerRef).flatMap(e -> conversations.findById(e.getConversationId()))
                .map(c -> c.getTenantId()).orElse(null);
    }

    private record EntryAccess(ConversationEntry entry, ConversationAccess access, String username) {
    }

    private Optional<EntryAccess> access(String entryUid, Long pageId) {
        try {
            var viewer = viewers.current(pageId);
            return entries.findByEntryUid(entryUid).flatMap(e -> conversations.findById(e.getConversationId())
                    .flatMap(c -> store.openVisible(store.current(c), viewer))
                    .map(open -> new EntryAccess(e, open.access(), viewer.username())));
        } catch (AccessDeniedException e) {
            return Optional.empty();
        }
    }
}
