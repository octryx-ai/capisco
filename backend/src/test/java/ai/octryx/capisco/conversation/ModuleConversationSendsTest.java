package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.service.ModuleConversations;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.AppendResult;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry;
import ai.octryx.capisco.moduleapi.messaging.OutboundEntry;
import ai.octryx.capisco.outbox.OutboxMessageRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Instant;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

/** A module answers a conversation of its workspace; the sent entry and its outbox message commit together. */
@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ModuleConversationSendsTest {

    @Autowired ModuleConversations gateway;
    @Autowired InboundAccountRepository accounts;
    @Autowired OutboxMessageRepository outbox;
    @Autowired ObjectMapper json;

    @Test
    @DisplayName("The reply carries its external id, threads answers back and queues the channel payload")
    void sendsAndThreadsBack() throws Exception {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox");
        a.setTenantId(4L);
        a.setWorkspaceId(30L);
        a.setCreatedAt(Instant.now());
        long inbox = accounts.save(a).getId();
        AppendResult first = gateway.appendInbound(new InboundEntry("test", inbox, "<c1@example.test>", List.of(), null,
                "customer@example.test", "Customer", List.of(), List.of(), "Help", "Please help", null));

        var context = gateway.replyContext(30L, first.conversationReference()).orElseThrow();
        assertEquals(List.of("customer@example.test"), context.externalParticipants());
        assertEquals("<c1@example.test>", context.history().getFirst().externalId());
        assertTrue(gateway.replyContext(31L, first.conversationReference()).isEmpty(), "another workspace sees nothing");

        OutboundEntry.Sent sent = gateway.appendOutbound(new OutboundEntry("test", 30L, first.conversationReference(),
                first.entryId(), "Agent", "team@example.test", List.of("customer@example.test"), "Re: Help",
                "Here you go", null, "<r1@team.test>", Map.of("identity", "support"), List.of(), "agent"));
        var queued = outbox.findById(sent.outboxId()).orElseThrow();
        assertEquals(4L, queued.getTenantId(), "the outbox message carries the conversation's tenant");
        Map<?, ?> payload = json.readValue(queued.getPayload(), Map.class);
        assertEquals("<c1@example.test>", payload.get("inReplyTo"));
        assertEquals(Map.of("identity", "support", "workspaceId", 30, "attachments", List.of()),
                payload.get("channelPayload"));

        AppendResult answer = gateway.appendInbound(new InboundEntry("test", inbox, "<c2@example.test>",
                List.of("<r1@team.test>"), null, "customer@example.test", "Customer", List.of(), List.of(), "Re: Help",
                "Thanks", null));
        assertEquals(first.conversationReference(), answer.conversationReference());

        assertThrows(RuntimeException.class, () -> gateway.appendOutbound(new OutboundEntry("test", 31L,
                first.conversationReference(), null, null, null, List.of("x@example.test"), null, "Nope", null, null,
                Map.of(), List.of(), "agent")), "never into another workspace's conversation");
    }
}
