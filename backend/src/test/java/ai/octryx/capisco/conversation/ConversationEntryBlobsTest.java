package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationViewers;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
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
class ConversationEntryBlobsTest {

    /** The session viewer, set by the test instead of resolved from a request. */
    static class FixedViewers extends ConversationViewers {
        ConversationViewer viewer;

        FixedViewers() {
            super(null, null, null, null, "EXTERNAL");
        }

        @Override
        public ConversationViewer current(Long pageId) {
            return viewer;
        }
    }

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired ConversationEntryRepository entries;
    @Autowired ConversationRepository conversations;

    static final ConversationViewer TEAM = new ConversationViewer("agent", null, false, false, false, Set.of(1L),
            false, null, Optional.of(Set.of(3L)));
    static final ConversationViewer CUSTOMER = new ConversationViewer("customer", "customer@example.test", false,
            false, true, Set.of(), false, null, Optional.of(Set.of(3L)));
    static final ConversationViewer STRANGER = new ConversationViewer("stranger", "stranger@example.test", false,
            false, true, Set.of(), false, null, Optional.of(Set.of(3L)));

    @Test
    @DisplayName("Files of a conversation entry follow the entry's visibility")
    void filesFollowTheEntry() {
        var viewers = new FixedViewers();
        var policy = new ConversationEntryBlobs(entries, conversations, store, viewers);
        String ref = store.create(new NewConversation(1L, 3L, "Files", null, null, null, null,
                List.of(new NewParticipant("customer@example.test", null, ParticipantRole.REQUESTER, true))), TEAM)
                .conversation().getPublicRef();
        var note = writer.add(ref, NewEntry.note("internal file"), TEAM);
        var publicReply = writer.add(ref, new NewEntry(EntryKind.MESSAGE_OUT, EntryVisibility.PUBLIC, null, null,
                List.of(), null, "see attachment", null, null, null, null, null), TEAM);
        var customerMessage = writer.add(ref, new NewEntry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, null, null,
                List.of(), null, "my screenshot", null, null, null, null, null), CUSTOMER);

        viewers.viewer = TEAM;
        assertTrue(policy.canRead(note.getEntryUid(), null));
        assertTrue(policy.canWrite(publicReply.getEntryUid(), null));
        assertEquals(3L, policy.tenantOf(note.getEntryUid()));

        viewers.viewer = CUSTOMER;
        assertFalse(policy.canRead(note.getEntryUid(), null), "files of internal notes never reach outsiders");
        assertTrue(policy.canRead(publicReply.getEntryUid(), null));
        assertFalse(policy.canWrite(publicReply.getEntryUid(), null), "not their own message");
        assertTrue(policy.canWrite(customerMessage.getEntryUid(), null));

        viewers.viewer = STRANGER;
        assertFalse(policy.canRead(publicReply.getEntryUid(), null));
        assertFalse(policy.canRead("no-such-entry", null));
    }
}
