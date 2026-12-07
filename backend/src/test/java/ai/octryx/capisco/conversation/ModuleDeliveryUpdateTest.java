package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.service.ModuleConversations;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.AppendResult;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry;
import ai.octryx.capisco.moduleapi.messaging.OutboundEntry;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** A channel reports later what became of a sent message: the entry's status changes and an internal event says why. */
@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ModuleDeliveryUpdateTest {

    @Autowired ModuleConversations gateway;
    @Autowired InboundAccountRepository accounts;
    @Autowired ConversationEntryRepository entries;

    @Test
    @DisplayName("Only a sent entry of the workspace changes; the reason is an internal event; bad input is refused")
    void updatesSentEntryOnly() {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox");
        a.setTenantId(5L);
        a.setWorkspaceId(40L);
        a.setCreatedAt(Instant.now());
        long inbox = accounts.save(a).getId();
        AppendResult received = gateway.appendInbound(new InboundEntry("test", inbox, "<d1@example.test>", List.of(),
                null, "customer@example.test", "Customer", List.of(), List.of(), "Help", "Please help", null));
        OutboundEntry.Sent sent = gateway.appendOutbound(new OutboundEntry("test", 40L,
                received.conversationReference(), received.entryId(), "Agent", "team@example.test",
                List.of("customer@example.test"), "Re: Help", "Here you go", null, "<s1@team.test>", Map.of(),
                List.of(), "agent"));

        assertTrue(gateway.updateDelivery(40L, sent.entryId(), "BOUNCED", "customer@example.test: failed 5.1.1"));
        ConversationEntry entry = entries.findByEntryUid(sent.entryId()).orElseThrow();
        assertEquals("BOUNCED", entry.getDeliveryStatus());
        ConversationEntry event = entries.findAll().stream().filter(e -> e.getKind() == EntryKind.EVENT)
                .filter(e -> e.getConversationId().equals(entry.getConversationId())).reduce((x, y) -> y).orElseThrow();
        assertEquals(EntryVisibility.INTERNAL, event.getVisibility());
        assertEquals("delivery", event.getEventType());
        assertTrue(event.getBodyText().contains("5.1.1"));

        assertFalse(gateway.updateDelivery(41L, sent.entryId(), "DELIVERED", null), "another workspace changes nothing");
        assertFalse(gateway.updateDelivery(40L, received.entryId(), "BOUNCED", null), "a received entry is not sent");
        assertFalse(gateway.updateDelivery(40L, "unknown", "BOUNCED", null));
        assertThrows(IllegalArgumentException.class, () -> gateway.updateDelivery(40L, sent.entryId(), "bad status!", null));
        assertEquals("BOUNCED", entries.findByEntryUid(sent.entryId()).orElseThrow().getDeliveryStatus());
    }
}
