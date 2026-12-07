package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.*;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.outbox.OutboxService;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * Writes entries. A public outgoing message with a channel is queued in the outbox in the same transaction, so the
 * entry and its delivery job commit together; internal entries never reach the outbox.
 */
@Service
@Transactional
public class ConversationWriter {

    private final ConversationStore store;
    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;
    private final OutboxService outbox;
    private final ObjectMapper json;
    private final org.springframework.beans.factory.ObjectProvider<PersonNames> names;

    public ConversationWriter(ConversationStore store, ConversationRepository conversations,
                              ConversationEntryRepository entries, OutboxService outbox, ObjectMapper json,
                              org.springframework.beans.factory.ObjectProvider<PersonNames> names) {
        this.store = store;
        this.conversations = conversations;
        this.entries = entries;
        this.outbox = outbox;
        this.json = json;
        this.names = names;
    }

    public ConversationEntry add(String reference, NewEntry entry, ConversationViewer viewer) {
        return add(store.open(reference, viewer), entry, viewer);
    }

    public ConversationEntry add(OpenConversation open, NewEntry request, ConversationViewer viewer) {
        return addQueued(open, request, viewer, Map.of()).entry();
    }

    /** The written entry and, for a queued message, its outbox id (else null). */
    public record Written(ConversationEntry entry, Long outboxId) {
    }

    /** Like {@link #add}, with extra channel data for the outbox payload ({@code channelPayload}). */
    public Written addQueued(OpenConversation open, NewEntry request, ConversationViewer viewer,
                             Map<String, Object> channelPayload) {
        Conversation c = open.conversation();
        EntryKind kind = request.kind() == null ? EntryKind.MESSAGE_IN : request.kind();
        EntryVisibility visibility = visibilityOf(kind, request.visibility());
        if (!ConversationVisibility.canWrite(open.access(), kind, visibility)) {
            throw ConversationException.forbidden("conversation.writeNotAllowed", "You may not write this entry");
        }
        String text = ConversationBodies.text(request.bodyText(), request.bodyHtml());
        if (text.isBlank()) throw ConversationException.invalid("conversation.bodyRequired", "The text is empty");
        String channel = ConversationStore.clip(request.channel(), 60);
        String externalId = ConversationStore.clip(request.externalId(), 500);
        if (channel != null && externalId != null) {
            Optional<ConversationEntry> known = entries.findByChannelAndExternalId(channel, externalId).stream()
                    .filter(e -> e.getConversationId().equals(c.getId())).findFirst();
            if (known.isPresent()) return new Written(known.get(), null);
        }
        ConversationEntry parent = parentOf(open, request.parentEntryId());
        List<String> recipients = recipients(open, kind, visibility, request.recipients());
        boolean team = open.full();

        ConversationEntry e = new ConversationEntry();
        e.setEntryUid(UUID.randomUUID().toString());
        e.setConversationId(c.getId());
        e.setKind(kind);
        e.setVisibility(visibility);
        e.setAuthorUsername(viewer.username());
        String author = team ? firstNonBlank(request.authorAddress(), viewer.address()) : viewer.address();
        // A received mail without a display name is shown by its sender's address, never by the module that stored it.
        String sender = kind == EntryKind.MESSAGE_IN ? ConversationStore.address(author) : null;
        String fallbackName = sender != null ? sender : PersonNames.of(names, viewer.username());
        e.setAuthorName(ConversationStore.clip(firstNonBlank(request.authorName(), fallbackName), 200));
        e.setAuthorAddress(ConversationStore.address(author));
        e.setRecipients(write(recipients));
        e.setSubject(ConversationStore.clip(firstNonBlank(request.subject(), c.getSubject()), 500));
        e.setBodyText(text);
        e.setBodyHtml(ConversationBodies.sanitize(request.bodyHtml()));
        e.setParentUid(parent == null ? null : parent.getEntryUid());
        e.setChannel(channel);
        e.setExternalId(externalId);
        e.setEventType(kind == EntryKind.EVENT ? ConversationStore.clip(request.eventType(), 60) : null);
        e.setCreatedAt(store.now());
        boolean queue = kind == EntryKind.MESSAGE_OUT && visibility == EntryVisibility.PUBLIC && channel != null;
        if (queue) e.setDeliveryStatus("PENDING");
        ConversationEntry saved = entries.save(e);
        joinParticipants(c, kind, visibility, saved, recipients);
        c.setUpdatedAt(store.now());
        conversations.save(c);
        Long outboxId = queue ? enqueue(c, saved, parent, recipients, viewer, channelPayload) : null;
        if (store.events() != null) store.events().entryAdded(c, saved);
        return new Written(saved, outboxId);
    }

    /** A system event in the history, internal unless stated otherwise. */
    public ConversationEntry event(Conversation c, String eventType, String text, String actor) {
        ConversationEntry e = new ConversationEntry();
        e.setEntryUid(UUID.randomUUID().toString());
        e.setConversationId(c.getId());
        e.setKind(EntryKind.EVENT);
        e.setVisibility(EntryVisibility.INTERNAL);
        e.setAuthorUsername(actor);
        e.setAuthorName(PersonNames.of(names, actor));
        e.setBodyText(text);
        e.setEventType(eventType);
        e.setCreatedAt(store.now());
        return entries.save(e);
    }

    private static EntryVisibility visibilityOf(EntryKind kind, EntryVisibility asked) {
        if (kind == EntryKind.NOTE) return EntryVisibility.INTERNAL;
        if (asked != null) return asked;
        return kind == EntryKind.EVENT ? EntryVisibility.INTERNAL : EntryVisibility.PUBLIC;
    }

    private ConversationEntry parentOf(OpenConversation open, String parentUid) {
        if (parentUid == null || parentUid.isBlank()) return null;
        return store.entries(open).stream().filter(e -> e.getEntryUid().equals(parentUid.trim())).findFirst()
                .orElseThrow(() -> ConversationException.invalid("conversation.parent", "Unknown parent entry"));
    }

    /** A public outgoing message without recipients goes to the external participants. */
    private static List<String> recipients(OpenConversation open, EntryKind kind, EntryVisibility visibility,
                                           List<String> asked) {
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (String raw : asked) {
            String address = ConversationStore.address(raw);
            if (address == null) throw ConversationException.invalid("conversation.recipient", "Invalid recipient");
            out.add(address);
        }
        if (out.isEmpty() && kind == EntryKind.MESSAGE_OUT && visibility == EntryVisibility.PUBLIC) {
            open.participants().stream().filter(ConversationParticipant::isExternal)
                    .map(ConversationParticipant::getAddress).forEach(out::add);
        }
        return List.copyOf(out);
    }

    /** Senders of received messages and recipients of public sent ones become external participants. */
    private void joinParticipants(Conversation c, EntryKind kind, EntryVisibility visibility, ConversationEntry e,
                                  List<String> recipients) {
        if (visibility != EntryVisibility.PUBLIC) return;
        if (kind == EntryKind.MESSAGE_IN && e.getAuthorAddress() != null) {
            boolean first = store.participantsOf(c.getId()).stream()
                    .noneMatch(p -> p.getRole() == ParticipantRole.REQUESTER);
            store.join(c.getId(), new NewParticipant(e.getAuthorAddress(), e.getAuthorName(),
                    first ? ParticipantRole.REQUESTER : ParticipantRole.CC, true));
        }
        if (kind == EntryKind.MESSAGE_OUT) {
            recipients.forEach(r -> store.join(c.getId(), new NewParticipant(r, null, ParticipantRole.CC, true)));
        }
    }

    private long enqueue(Conversation c, ConversationEntry e, ConversationEntry parent, List<String> recipients,
                         ConversationViewer viewer, Map<String, Object> channelPayload) {
        if (recipients.isEmpty()) {
            throw ConversationException.invalid("conversation.recipientsRequired", "A public message needs recipients");
        }
        Map<String, Object> payload = new LinkedHashMap<>();
        payload.put("conversation", c.getPublicRef());
        payload.put("entryId", e.getEntryUid());
        payload.put("subject", e.getSubject());
        payload.put("bodyText", e.getBodyText());
        payload.put("bodyHtml", e.getBodyHtml());
        payload.put("inReplyTo", parent == null ? null : parent.getExternalId());
        payload.put("references", ancestry(parent));
        payload.put("author", e.getAuthorName());
        if (channelPayload != null && !channelPayload.isEmpty()) payload.put("channelPayload", channelPayload);
        return outbox.enqueue(new OutboxService.Request(c.getTenantId(), e.getChannel(), e.getEntryUid(), payload,
                recipients, e.getEntryUid(), viewer.username()));
    }

    /** External ids of the public ancestors, oldest first, at most 20. */
    private List<String> ancestry(ConversationEntry parent) {
        LinkedList<String> chain = new LinkedList<>();
        ConversationEntry at = parent;
        for (int i = 0; at != null && i < 20; i++) {
            if (ConversationVisibility.isPublic(at) && at.getExternalId() != null) chain.addFirst(at.getExternalId());
            at = at.getParentUid() == null ? null : entries.findByEntryUid(at.getParentUid()).orElse(null);
        }
        return List.copyOf(chain);
    }

    private String write(List<String> values) {
        try {
            return json.writeValueAsString(values);
        } catch (JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
    }

    private static String firstNonBlank(String a, String b) {
        return a != null && !a.isBlank() ? a : b;
    }
}
