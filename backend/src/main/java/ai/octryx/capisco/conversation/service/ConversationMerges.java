package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.*;
import ai.octryx.capisco.conversation.repository.ConversationAliasRepository;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationParticipantRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Merge and split as single transactions. Entries keep their ids when they move; a merged conversation's reference
 * becomes an alias of the target, and both sides get a history event.
 */
@Service
@Transactional
public class ConversationMerges {

    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;
    private final ConversationParticipantRepository participants;
    private final ConversationAliasRepository aliases;

    public ConversationMerges(ConversationStore store, ConversationWriter writer, ConversationRepository conversations,
                              ConversationEntryRepository entries, ConversationParticipantRepository participants,
                              ConversationAliasRepository aliases) {
        this.store = store;
        this.writer = writer;
        this.conversations = conversations;
        this.entries = entries;
        this.participants = participants;
        this.aliases = aliases;
    }

    /** Moves everything of {@code sourceRef} into {@code targetRef}; both must share tenant and workspace. */
    public Conversation merge(String sourceRef, String targetRef, ConversationViewer viewer) {
        OpenConversation source = teamOpen(sourceRef, viewer);
        OpenConversation target = teamOpen(targetRef, viewer);
        Conversation from = source.conversation();
        Conversation into = target.conversation();
        if (from.getId().equals(into.getId())) {
            throw ConversationException.invalid("conversation.mergeSelf", "A conversation cannot be merged into itself");
        }
        requireSameScope(from, into);
        for (ConversationEntry e : entries.findByConversationIdOrderByCreatedAtAscIdAsc(from.getId())) {
            e.setConversationId(into.getId());
            entries.save(e);
        }
        for (ConversationParticipant p : participants.findByConversationIdOrderByIdAsc(from.getId())) {
            store.join(into.getId(), new NewParticipant(p.getAddress(), p.getDisplayName(), p.getRole(), p.isExternal()));
            participants.delete(p);
        }
        for (ConversationAlias old : aliases.findByConversationIdAndKind(from.getId(), AliasKind.MERGED)) {
            old.setConversationId(into.getId());
            aliases.save(old);
        }
        alias(from.getPublicRef(), into.getId(), AliasKind.MERGED, from.getId(), viewer);
        from.setStatus(ConversationStatus.MERGED);
        from.setMergedIntoId(into.getId());
        from.setUpdatedAt(store.now());
        conversations.save(from);
        writer.event(into, "merged", "Merged " + from.getPublicRef() + " into this conversation", viewer.username());
        if (store.events() != null) store.events().merged(from, into, viewer.username());
        return into;
    }

    /** Moves the chosen entries to a new conversation; at least one entry must stay behind. */
    public Conversation split(String reference, Collection<String> entryIds, String subject, ConversationViewer viewer) {
        OpenConversation source = teamOpen(reference, viewer);
        Conversation from = source.conversation();
        Set<String> wanted = new LinkedHashSet<>(entryIds == null ? List.of() : entryIds);
        List<ConversationEntry> all = entries.findByConversationIdOrderByCreatedAtAscIdAsc(from.getId());
        List<ConversationEntry> moving = all.stream().filter(e -> wanted.contains(e.getEntryUid())).toList();
        if (moving.isEmpty() || moving.size() != wanted.size()) {
            throw ConversationException.invalid("conversation.splitEntries", "Choose entries of this conversation");
        }
        if (moving.size() == all.size()) {
            throw ConversationException.invalid("conversation.splitAll", "At least one entry must stay");
        }
        List<NewParticipant> people = source.participants().stream()
                .map(p -> new NewParticipant(p.getAddress(), p.getDisplayName(), p.getRole(), p.isExternal())).toList();
        String title = subject != null && !subject.isBlank() ? subject : from.getSubject();
        Conversation into = store.create(new NewConversation(from.getWorkspaceId(), from.getTenantId(), title,
                from.getRecordKind(), from.getRecordType(), from.getRecordKey(), null, people), viewer).conversation();
        for (ConversationEntry e : moving) {
            e.setConversationId(into.getId());
            entries.save(e);
        }
        alias(from.getPublicRef(), into.getId(), AliasKind.SPLIT, from.getId(), viewer);
        writer.event(from, "split", "Split " + moving.size() + " entries into " + into.getPublicRef(), viewer.username());
        writer.event(into, "split", "Split from " + from.getPublicRef(), viewer.username());
        if (store.events() != null) {
            store.events().split(from, into, moving.stream().map(ConversationEntry::getEntryUid).toList(), viewer.username());
        }
        return into;
    }

    /** Merge and split lineage of a conversation, oldest first. */
    @Transactional(readOnly = true)
    public List<ConversationAlias> lineage(OpenConversation open) {
        Long id = open.conversation().getId();
        return aliases.findByConversationIdOrSourceConversationIdOrderByIdAsc(id, id);
    }

    private OpenConversation teamOpen(String reference, ConversationViewer viewer) {
        OpenConversation open = store.open(reference, viewer);
        if (!open.full()) throw ConversationException.forbidden("conversation.teamOnly", "Only the team may do this");
        return open;
    }

    private static void requireSameScope(Conversation a, Conversation b) {
        if (!Objects.equals(a.getTenantId(), b.getTenantId()) || !Objects.equals(a.getWorkspaceId(), b.getWorkspaceId())) {
            throw ConversationException.invalid("conversation.mergeScope",
                    "Only conversations of the same tenant and workspace can be merged");
        }
    }

    private void alias(String reference, Long conversationId, AliasKind kind, Long sourceId, ConversationViewer viewer) {
        ConversationAlias alias = new ConversationAlias();
        alias.setReference(reference);
        alias.setConversationId(conversationId);
        alias.setKind(kind);
        alias.setSourceConversationId(sourceId);
        alias.setCreatedBy(viewer.username());
        alias.setCreatedAt(store.now());
        aliases.save(alias);
    }
}
