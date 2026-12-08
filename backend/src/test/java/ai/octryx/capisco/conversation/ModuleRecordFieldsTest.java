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
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.conversation.snippet.RecordValues;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** A module reads the fields of the record a conversation of its workspace is about, for mail placeholders. */
@SpringJUnitConfig({MessagingStoreConfig.class, ModuleRecordFieldsTest.Records.class})
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ModuleRecordFieldsTest {

    @Configuration
    static class Records {
        @Bean RecordValues recordValues() {
            return (workspaceId, type, key) -> "ticket".equals(type) && "T-7".equals(key) && workspaceId == 30L
                    ? Map.of("priority", "High") : Map.of();
        }
    }

    @Autowired ModuleConversations gateway;
    @Autowired InboundAccountRepository accounts;
    @Autowired ConversationRepository conversations;

    @Test
    @DisplayName("The record's fields come back for its own workspace only, and nothing without a record")
    void recordFields() {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox");
        a.setWorkspaceId(30L);
        a.setCreatedAt(Instant.now());
        long inbox = accounts.save(a).getId();
        AppendResult first = gateway.appendInbound(new InboundEntry("test", inbox, "<f1@example.test>", List.of(), null,
                "customer@example.test", "Customer", List.of(), List.of(), "Help", "Please help", null));
        assertEquals(Map.of(), gateway.recordFields(30L, first.conversationReference()), "no record yet");

        var c = conversations.findAll().stream().filter(x -> x.getPublicRef().equals(first.conversationReference()))
                .findFirst().orElseThrow();
        c.setRecordKind("OBJECT");
        c.setRecordType("ticket");
        c.setRecordKey("T-7");
        conversations.save(c);

        assertEquals(Map.of("priority", "High"), gateway.recordFields(30L, first.conversationReference()));
        assertEquals(Map.of(), gateway.recordFields(31L, first.conversationReference()), "another workspace sees nothing");
    }
}
