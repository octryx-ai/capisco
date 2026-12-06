package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.conversation.web.ConversationController;
import ai.octryx.capisco.conversation.web.ConversationViews;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.outbox.OutboxMessageRepository;
import com.fasterxml.jackson.databind.DeserializationFeature;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationRestSendTest {

    static final ConversationViewer PAGE_VIEWER = new ConversationViewer("viewer", null, false, false, false, Set.of(),
            true, 5L, Optional.of(Set.of(9L)));

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired ConversationMerges merges;
    @Autowired ConversationEntryRepository entries;
    @Autowired OutboxMessageRepository outbox;

    @Test
    @DisplayName("Storing an entry over REST never sends it, even when the request names a channel")
    void restDoesNotBypassTheWorkflow() throws Exception {
        var viewers = new ConversationEntryBlobsTest.FixedViewers();
        viewers.viewer = PAGE_VIEWER;
        var views = new ConversationViews(new ObjectMapper(), null) {
            @Override
            public List<Map<String, Object>> entryRows(OpenConversation open, List<ConversationEntry> rows, String reader) {
                return rows.stream().map(e -> Map.<String, Object>of("id", e.getEntryUid())).toList();
            }
        };
        var controller = new ConversationController(viewers, store, writer, merges, views);
        String ref = store.create(new NewConversation(5L, 9L, "Order question", null, null, null, null,
                List.of(new NewParticipant("customer@example.test", null, ParticipantRole.REQUESTER, true))), PAGE_VIEWER)
                .conversation().getPublicRef();

        var json = new ObjectMapper().configure(DeserializationFeature.FAIL_ON_UNKNOWN_PROPERTIES, false);
        var request = json.readValue("{\"kind\":\"out\",\"visibility\":\"public\",\"text\":\"Sent without approval?\","
                + "\"recipients\":[\"anyone@example.test\"],\"channel\":\"test\"}", ConversationController.EntryRequest.class);
        long queuedBefore = outbox.count();
        var answer = controller.add(ref, request, 1L);

        assertEquals(queuedBefore, outbox.count(), "nothing reached the outbox");
        var stored = entries.findByEntryUid(String.valueOf(answer.getBody().get("id"))).orElseThrow();
        assertNull(stored.getChannel());
        assertNull(stored.getDeliveryStatus());
    }
}
