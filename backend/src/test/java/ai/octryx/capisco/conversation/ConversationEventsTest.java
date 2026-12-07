package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.workflow.event.CoreEvents;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(ConversationEventsTest.Config.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationEventsTest {

    /** Keeps what was published instead of running workflows. */
    static final class Recorder extends WorkspaceEvents {
        record Published(String type, long workspace, Map<String, Object> data, String key) {
        }

        final List<Published> published = new ArrayList<>();

        Recorder() {
            super(null, null, null, (w, i) -> { }, null, null);
        }

        @Override
        public void publish(String type, long workspace, Map<String, Object> payload, String key) {
            published.add(new Published(type, workspace, payload, key));
        }
    }

    @Configuration
    @Import({MessagingStoreConfig.class, ConversationEvents.class})
    static class Config {
        @Bean Recorder workspaceEvents() {
            return new Recorder();
        }
    }

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired ConversationMerges merges;
    @Autowired Recorder events;

    final ConversationViewer agent = new ConversationViewer("agent", "agent@team.test", false, false, false, Set.of(100L),
            false, null, Optional.of(Set.of(7L)));

    @BeforeEach
    void reset() {
        events.published.clear();
    }

    String start(String subject) {
        return store.create(new NewConversation(100L, 7L, subject, null, null, null, null,
                List.of(new NewParticipant("ann@example.test", "Ann", ParticipantRole.REQUESTER, true))), agent)
                .conversation().getPublicRef();
    }

    List<String> published() {
        assertTrue(events.published.stream().allMatch(p -> p.workspace() == 100L), "always the conversation's workspace");
        return events.published.stream().map(Recorder.Published::type).toList();
    }

    @Test
    @DisplayName("Messages and notes are published with their workspace; history events are not")
    void entries() {
        String ref = start("Printer");
        events.published.clear();
        var note = writer.add(ref, NewEntry.note("Check the model"), agent);
        writer.add(ref, new NewEntry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, null, null, List.of(), null,
                "It jams", null, null, null, null, null), agent);
        assertEquals(2, published().stream().filter(CoreEvents.ENTRY_ADDED::equals).count());
        var first = events.published.getFirst();
        assertEquals("entry:" + note.getEntryUid(), first.key());
        assertEquals("note", first.data().get("kind"));
        assertEquals("internal", first.data().get("visibility"));
        assertEquals(ref, first.data().get("conversation"));
    }

    @Test
    @DisplayName("A new participant, a merge and a split are published")
    void participantsMergeSplit() {
        String a = start("First");
        String b = start("Second");
        assertTrue(published().contains(CoreEvents.PARTICIPANT_ADDED), "the requester joined");
        events.published.clear();
        var kept = writer.add(a, NewEntry.note("stays"), agent);
        var moved = writer.add(a, NewEntry.note("moves"), agent);
        merges.merge(b, a, agent);
        assertTrue(published().contains(CoreEvents.MERGED));
        events.published.clear();
        merges.split(a, List.of(moved.getEntryUid()), "Moved", agent);
        assertTrue(published().contains(CoreEvents.SPLIT));
        assertNotNull(kept);
    }
}
