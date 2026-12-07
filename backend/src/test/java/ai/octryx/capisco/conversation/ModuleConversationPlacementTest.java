package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.ModuleConversations;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.AppendResult;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry.Placement;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Instant;
import java.util.List;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/** A module that threads itself places entries; lookups and events stay inside the account's scope. */
@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ModuleConversationPlacementTest {

    @Autowired ModuleConversations gateway;
    @Autowired ConversationStore store;
    @Autowired InboundAccountRepository accounts;

    long account(long tenant, long workspace) {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox " + workspace);
        a.setTenantId(tenant);
        a.setWorkspaceId(workspace);
        a.setCreatedAt(Instant.now());
        return accounts.save(a).getId();
    }

    static InboundEntry mail(long account, String id, List<String> refs, String reference, Placement placement) {
        return new InboundEntry("mail", account, id, refs, reference, "customer@example.test", "Customer",
                List.of("team@example.test"), List.of(), "Question", "Text of " + id, null, placement, List.of());
    }

    @Test
    @DisplayName("NEW always starts a conversation, even when a reference would match")
    void newPlacement() {
        long inbox = account(1, 20);
        AppendResult first = gateway.appendInbound(mail(inbox, "<p1@example.test>", List.of(), null, Placement.THREAD));
        AppendResult forced = gateway.appendInbound(mail(inbox, "<p2@example.test>", List.of("<p1@example.test>"),
                first.conversationReference(), Placement.NEW));
        assertTrue(forced.createdConversation());
        assertNotEquals(first.conversationReference(), forced.conversationReference());
    }

    @Test
    @DisplayName("INTO goes to the named conversation only, with the parent taken from its own entries")
    void intoPlacement() {
        long inbox = account(1, 21);
        AppendResult a = gateway.appendInbound(mail(inbox, "<i1@example.test>", List.of(), null, Placement.THREAD));
        AppendResult b = gateway.appendInbound(mail(inbox, "<i2@example.test>", List.of(), null, Placement.THREAD));
        AppendResult into = gateway.appendInbound(mail(inbox, "<i3@example.test>",
                List.of("<i1@example.test>", "<i2@example.test>"), a.conversationReference(), Placement.INTO));
        assertEquals(a.conversationReference(), into.conversationReference(), "not b, although b is referenced last");
        var team = new ConversationViewer("agent", null, false, false, false, Set.of(21L), false, null,
                Optional.of(Set.of(1L)));
        List<ConversationEntry> entries = store.entries(store.open(a.conversationReference(), team));
        assertEquals(entries.getFirst().getEntryUid(), entries.getLast().getParentUid());
        assertNotEquals(a.conversationReference(), b.conversationReference());

        long otherWorkspace = account(1, 22);
        assertThrows(RuntimeException.class, () -> gateway.appendInbound(mail(otherWorkspace, "<i4@example.test>",
                List.of(), a.conversationReference(), Placement.INTO)), "never into another workspace");
    }

    @Test
    @DisplayName("Locate, participants and events answer only for conversations in the account's scope")
    void lookupsAndEvents() {
        long inbox = account(2, 23);
        long other = account(3, 23);
        AppendResult a = gateway.appendInbound(mail(inbox, "<l1@example.test>", List.of(), null, Placement.THREAD));
        assertEquals(List.of(a.conversationReference()), gateway.locate(inbox, "mail", "<l1@example.test>"));
        assertTrue(gateway.locate(other, "mail", "<l1@example.test>").isEmpty(), "another tenant finds nothing");
        assertTrue(gateway.participants(inbox, a.conversationReference()).contains("customer@example.test"));
        assertTrue(gateway.participants(other, a.conversationReference()).isEmpty());

        gateway.recordEvent(inbox, a.conversationReference(), "delivery", "Delivery failed for x@example.test");
        var team = new ConversationViewer("agent", null, false, false, false, Set.of(23L), false, null,
                Optional.of(Set.of(2L)));
        ConversationEntry event = store.entries(store.open(a.conversationReference(), team)).getLast();
        assertEquals(EntryKind.EVENT, event.getKind());
        assertEquals(EntryVisibility.INTERNAL, event.getVisibility(), "events never reach external participants");
        assertThrows(RuntimeException.class, () -> gateway.recordEvent(other, a.conversationReference(), "x", "y"));
    }
}
