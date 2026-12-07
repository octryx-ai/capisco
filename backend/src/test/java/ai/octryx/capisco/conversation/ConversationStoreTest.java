package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationAccess;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.*;
import ai.octryx.capisco.conversation.repository.ConversationAliasRepository;
import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.outbox.OutboxMessageRepository;
import ai.octryx.capisco.outbox.OutboxRecipientRepository;
import ai.octryx.capisco.outbox.OutboxWorker;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationStoreTest {

    static final long TENANT = 7L;
    static final long OTHER_TENANT = 8L;
    static final long SUPPORT = 100L;
    static final long SALES = 200L;

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired ConversationMerges merges;
    @Autowired ConversationAliasRepository aliases;
    @Autowired OutboxMessageRepository outbox;
    @Autowired OutboxRecipientRepository outboxRecipients;
    @Autowired OutboxWorker worker;
    @Autowired ConversationEntryRepository entries;

    static ConversationViewer agent(long workspace, long tenant) {
        return new ConversationViewer("agent", "agent@team.test", false, false, false, Set.of(workspace), false, null,
                Optional.of(Set.of(tenant)));
    }

    static ConversationViewer customer(String address) {
        return new ConversationViewer("customer", address, false, false, true, Set.of(), false, null,
                Optional.of(Set.of(TENANT)));
    }

    OpenConversation start(String subject) {
        return store.create(new NewConversation(SUPPORT, TENANT, subject, "OBJECT", "request", "4711", null,
                List.of(new NewParticipant("Customer@Example.test", "Customer", ParticipantRole.REQUESTER, true))),
                agent(SUPPORT, TENANT));
    }

    NewEntry message(EntryKind kind, EntryVisibility visibility, String text, String channel, String externalId) {
        return new NewEntry(kind, visibility, null, null, List.of(), null, text, null, null, channel, externalId, null);
    }

    @Test
    @DisplayName("Internal entries never reach an external participant, through any read path")
    void externalReadsPublicOnly() {
        String ref = start("Printer jams").conversation().getPublicRef();
        var team = agent(SUPPORT, TENANT);
        writer.add(ref, message(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, "It jams again", null, null), team);
        writer.add(ref, NewEntry.note("Known issue, ask for the model"), team);
        writer.add(ref, message(EntryKind.MESSAGE_OUT, EntryVisibility.INTERNAL, "FYI escalated", null, null), team);
        writer.add(ref, message(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC, "Which model?", null, null), team);

        OpenConversation asCustomer = store.open(ref, customer("customer@example.test"));
        assertEquals(ConversationAccess.PUBLIC_ONLY, asCustomer.access());
        assertEquals(List.of("It jams again", "Which model?"),
                store.entries(asCustomer).stream().map(ConversationEntry::getBodyText).toList());
        assertEquals(4, store.entries(store.open(ref, team)).size());

        assertThrows(ConversationException.class, () -> store.open(ref, customer("someone@example.test")));
        var reply = writer.add(ref, message(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, "Model X", null, null),
                customer("customer@example.test"));
        assertEquals("customer@example.test", reply.getAuthorAddress(), "an external writer cannot claim another address");
        assertThrows(ConversationException.class, () -> writer.add(ref, NewEntry.note("sneaky"),
                customer("customer@example.test")));
    }

    @Test
    @DisplayName("Other tenants and other workspaces do not find a conversation at all")
    void tenantAndWorkspaceRules() {
        String ref = start("Scoped").conversation().getPublicRef();
        assertThrows(ConversationException.class, () -> store.open(ref, agent(SUPPORT, OTHER_TENANT)));
        assertThrows(ConversationException.class, () -> store.open(ref, agent(SALES, TENANT)));
        assertThrows(ConversationException.class, () -> store.create(new NewConversation(SUPPORT, OTHER_TENANT,
                "Elsewhere", null, null, null, null, List.of()), agent(SUPPORT, TENANT)));
        assertEquals(1, store.forRecord("object", "request", "4711", agent(SUPPORT, TENANT)).stream()
                .filter(o -> o.conversation().getPublicRef().equals(ref)).count());
        assertTrue(store.forRecord("OBJECT", "request", "4711", agent(SALES, TENANT)).isEmpty());
    }

    @Test
    @DisplayName("A public sent message with a channel is queued in the same transaction; notes and internal messages never")
    void outboxOnlyForPublicSends() {
        String ref = start("Outbox").conversation().getPublicRef();
        var team = agent(SUPPORT, TENANT);
        long before = outbox.count();
        var note = writer.add(ref, new NewEntry(EntryKind.NOTE, EntryVisibility.PUBLIC, null, null,
                List.of("customer@example.test"), null, "internal", null, null, "test", null, null), team);
        assertEquals(EntryVisibility.INTERNAL, note.getVisibility(), "a note is always internal");
        writer.add(ref, message(EntryKind.MESSAGE_OUT, EntryVisibility.INTERNAL, "between agents", "test", null), team);
        assertEquals(before, outbox.count());

        var sent = writer.add(ref, message(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC, "Fixed", "test", null), team);
        var queued = outbox.findByChannelAndIdempotencyKey("test", sent.getEntryUid()).orElseThrow();
        assertEquals(sent.getEntryUid(), queued.getSourceEntryUid());
        assertEquals(List.of("customer@example.test"), outboxRecipients.findByMessageIdOrderByIdAsc(queued.getId())
                .stream().map(r -> r.getAddress()).toList(), "no recipients given: the external participants");
        assertEquals("PENDING", sent.getDeliveryStatus());
        assertThrows(IllegalArgumentException.class, () -> writer.add(ref,
                message(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC, "Nowhere", "unknown-channel", null), team));
    }

    @Test
    @DisplayName("Merge moves entries, keeps their ids, writes history and forwards old references, also chained")
    void mergeWithAliases() {
        var team = agent(SUPPORT, TENANT);
        String first = start("First").conversation().getPublicRef();
        String second = start("Second").conversation().getPublicRef();
        String third = start("Third").conversation().getPublicRef();
        var moved = writer.add(first, message(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, "from first", "test",
                "<a@example.test>"), team);

        merges.merge(first, second, team);
        assertEquals(second, store.resolve(first).orElseThrow().getPublicRef());
        var target = store.open(first, team);
        assertEquals(second, target.conversation().getPublicRef());
        var entries = store.entries(target);
        assertTrue(entries.stream().anyMatch(e -> e.getEntryUid().equals(moved.getEntryUid())));
        assertTrue(entries.stream().anyMatch(e -> e.getKind() == EntryKind.EVENT && "merged".equals(e.getEventType())));

        merges.merge(second, third, team);
        assertEquals(third, store.resolve(first).orElseThrow().getPublicRef(), "the older alias follows along");
        assertEquals(third, store.resolve(second).orElseThrow().getPublicRef());
        assertEquals(2, aliases.findByConversationIdAndKind(store.resolve(third).orElseThrow().getId(),
                AliasKind.MERGED).size());

        String otherTenant = store.create(new NewConversation(SUPPORT, OTHER_TENANT, "Other", null, null, null, null,
                List.of()), agent(SUPPORT, OTHER_TENANT)).conversation().getPublicRef();
        var both = new ConversationViewer("lead", null, false, false, false, Set.of(SUPPORT), false, null,
                Optional.of(Set.of(TENANT, OTHER_TENANT)));
        assertThrows(ConversationException.class, () -> merges.merge(otherTenant, third, both));
        assertThrows(ConversationException.class, () -> merges.merge(third, third, team));
    }

    @Test
    @DisplayName("Split moves chosen entries to a new conversation; the original keeps its reference, lineage is kept")
    void splitWithLineage() {
        var team = agent(SUPPORT, TENANT);
        String ref = start("Two topics").conversation().getPublicRef();
        var keep = writer.add(ref, message(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, "topic one", "test",
                "<one@example.test>"), team);
        var go = writer.add(ref, message(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, "topic two", "test",
                "<two@example.test>"), team);
        assertThrows(ConversationException.class, () -> merges.split(ref, List.of(keep.getEntryUid(),
                go.getEntryUid()), null, team), "at least one entry must stay");

        Conversation created = merges.split(ref, List.of(go.getEntryUid()), "Topic two", team);
        assertNotEquals(ref, created.getPublicRef());
        assertEquals(ref, store.resolve(ref).orElseThrow().getPublicRef(), "the original keeps its reference");
        var newer = store.open(created.getPublicRef(), team);
        assertEquals(List.of("topic two", "Split from " + ref), store.entries(newer).stream()
                .map(ConversationEntry::getBodyText).toList());
        assertTrue(newer.participants().stream().anyMatch(p -> p.getAddress().equals("customer@example.test")));
        assertEquals(AliasKind.SPLIT, merges.lineage(newer).getFirst().getKind());
        var old = store.entries(store.open(ref, team));
        assertTrue(old.stream().noneMatch(e -> e.getEntryUid().equals(go.getEntryUid())));
        assertTrue(old.stream().anyMatch(e -> "split".equals(e.getEventType())));
    }

    @Test
    @DisplayName("The delivery status of a sent message follows its outbox message")
    void deliveryStatusFollowsOutbox() {
        String ref = start("Delivery").conversation().getPublicRef();
        var sent = writer.add(ref, message(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC, "On its way", "test", null),
                agent(SUPPORT, TENANT));
        worker.runOnce();
        assertEquals("SENT", entries.findByEntryUid(sent.getEntryUid()).orElseThrow().getDeliveryStatus());
    }

    @Test
    @DisplayName("A conversation about no record is linked once; the same link again is a no-op, another one is refused")
    void linkRecord() {
        OpenConversation open = store.create(new NewConversation(SUPPORT, TENANT, "Till offline", null, null, null, null,
                List.of()), agent(SUPPORT, TENANT));
        String ref = open.conversation().getPublicRef();
        assertThrows(ConversationException.class, () -> store.link(ref, "OBJECT", "ticket", "INC-1", agent(SALES, TENANT)),
                "another workspace's team cannot link it");
        assertTrue(store.link(ref, "object", "ticket", "INC-1", agent(SUPPORT, TENANT)));
        assertFalse(store.link(ref, "OBJECT", "ticket", "INC-1", agent(SUPPORT, TENANT)), "the same link changes nothing");
        assertThrows(ConversationException.class, () -> store.link(ref, "OBJECT", "ticket", "INC-2", agent(SUPPORT, TENANT)));
        assertThrows(ConversationException.class, () -> store.link(ref, "FILE", "ticket", "INC-1", agent(SUPPORT, TENANT)));
        assertEquals(List.of(ref), store.forRecord("OBJECT", "ticket", "INC-1", agent(SUPPORT, TENANT)).stream()
                .map(o -> o.conversation().getPublicRef()).toList());
    }
}
