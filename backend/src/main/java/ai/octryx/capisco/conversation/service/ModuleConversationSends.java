package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ConversationParticipant;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.moduleapi.messaging.ConversationGateway.PublicEntry;
import ai.octryx.capisco.moduleapi.messaging.OutboundEntry;
import ai.octryx.capisco.moduleapi.messaging.ReplyContext;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;
import java.util.regex.Pattern;

/**
 * Sending for modules: a module answers only conversations of the workspace it acts for. The sent entry and its
 * outbox message commit together; attachments must already belong to entries of the same conversation.
 */
@Service
@Transactional
public class ModuleConversationSends {

    private static final Pattern STATUS = Pattern.compile("[A-Z][A-Z_]{1,19}");

    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ModuleConversationFiles files;
    private final ConversationEntryRepository entries;
    private final ConversationRepository conversations;

    /** Record fields of the conversation's object, read as the signed-in caller; absent without the ontology. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.conversation.snippet.RecordValues records;

    public ModuleConversationSends(ConversationStore store, ConversationWriter writer, ModuleConversationFiles files,
                                   ConversationEntryRepository entries, ConversationRepository conversations) {
        this.store = store;
        this.writer = writer;
        this.files = files;
        this.entries = entries;
        this.conversations = conversations;
    }

    @Transactional(readOnly = true)
    public Optional<ReplyContext> replyContext(long workspaceId, String reference) {
        return open(workspaceId, reference).map(o -> new ReplyContext(o.conversation().getPublicRef(),
                o.conversation().getTenantId(), workspaceId, o.conversation().getSubject(),
                o.participants().stream().filter(ConversationParticipant::isExternal)
                        .map(ConversationParticipant::getAddress).toList(),
                publicEntries(store.entries(o))));
    }

    /** The record fields of the conversation's object as the caller may read them; empty without one. */
    @Transactional(readOnly = true)
    public Map<String, String> recordFields(long workspaceId, String reference) {
        if (records == null) return Map.of();
        return open(workspaceId, reference).map(OpenConversation::conversation)
                .filter(c -> "OBJECT".equals(c.getRecordKind()) && c.getRecordType() != null && c.getRecordKey() != null)
                .map(c -> records.of(workspaceId, c.getRecordType(), c.getRecordKey()))
                .orElse(Map.of());
    }

    public OutboundEntry.Sent appendOutbound(OutboundEntry out) {
        if (out.channel() == null || out.channel().isBlank()) throw new IllegalArgumentException("A channel is required");
        OpenConversation open = open(out.workspaceId(), out.conversationReference())
                .orElseThrow(ConversationException::notFound);
        String conversationRef = open.conversation().getPublicRef();
        for (String fileId : out.attachmentIds()) {
            if (!files.belongsTo(fileId, open.conversation().getId())) {
                throw ConversationException.invalid("conversation.attachment", "The file is not part of this conversation");
            }
        }
        Map<String, Object> extra = new LinkedHashMap<>(out.channelPayload());
        extra.put("workspaceId", out.workspaceId());
        extra.put("attachments", out.attachmentIds());
        ConversationWriter.Written written = writer.addQueued(open, new NewEntry(EntryKind.MESSAGE_OUT,
                EntryVisibility.PUBLIC, out.authorName(), out.authorAddress(), out.recipients(), out.subject(),
                out.bodyText(), out.bodyHtml(), out.parentEntryId(), out.channel().trim(), out.externalId(), null),
                actor(out.workspaceId(), open.conversation(), out.actor()), extra);
        long outboxId = written.outboxId() == null ? -1 : written.outboxId();
        return new OutboundEntry.Sent(conversationRef, written.entry().getEntryUid(), outboxId);
    }

    /** A later delivery outcome of a sent entry of the workspace; the text becomes an internal event. */
    public boolean updateDelivery(long workspaceId, String entryId, String status, String eventText) {
        if (status == null || !STATUS.matcher(status).matches()) {
            throw new IllegalArgumentException("A delivery status is upper case letters and underscores");
        }
        if (entryId == null) return false;
        Optional<ConversationEntry> found = entries.findByEntryUid(entryId.strip())
                .filter(e -> e.getKind() == EntryKind.MESSAGE_OUT);
        if (found.isEmpty()) return false;
        ConversationEntry entry = found.get();
        Optional<Conversation> owner = conversations.findById(entry.getConversationId())
                .filter(c -> Objects.equals(c.getWorkspaceId(), workspaceId));
        if (owner.isEmpty()) return false;
        entry.setDeliveryStatus(status);
        entries.save(entry);
        if (eventText != null && !eventText.isBlank()) {
            writer.event(owner.get(), "delivery", ConversationStore.clip(eventText, 4000), "module");
        }
        return true;
    }

    static List<PublicEntry> publicEntries(List<ConversationEntry> entries) {
        return entries.stream().filter(ConversationVisibility::isPublic)
                .map(e -> new PublicEntry(e.getEntryUid(), e.getExternalId(), e.getKind().wire(), e.getAuthorName(),
                        e.getSubject(), e.getBodyText())).toList();
    }

    private Optional<OpenConversation> open(long workspaceId, String reference) {
        return store.resolve(reference).map(store::current)
                .filter(c -> Objects.equals(c.getWorkspaceId(), workspaceId))
                .flatMap(c -> store.openVisible(c, actor(workspaceId, c, null)));
    }

    private static ConversationViewer actor(long workspaceId, Conversation c, String actor) {
        Optional<Set<Long>> tenants = c.getTenantId() == null ? Optional.empty() : Optional.of(Set.of(c.getTenantId()));
        String name = actor == null || actor.isBlank() ? "module" : actor.strip();
        return ConversationViewer.actingFor(name, workspaceId, tenants);
    }
}
