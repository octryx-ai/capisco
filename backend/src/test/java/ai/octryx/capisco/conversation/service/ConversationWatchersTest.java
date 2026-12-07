package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationReaders;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationWatcher;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.repository.ConversationWatcherRepository;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.notification.NotificationPublisher;
import ai.octryx.capisco.notification.NotificationRequest;
import ai.octryx.capisco.notification.NotificationTarget;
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

@SpringJUnitConfig(ConversationWatchersTest.Config.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationWatchersTest {

    static final long SPACE = 100L;
    static final long TENANT = 7L;

    /** Readers from a map the test changes, e.g. to take a watcher's access away. */
    static final class MapReaders implements ConversationReaders {
        final Map<String, ConversationViewer> byName = new HashMap<>();

        @Override
        public Optional<ConversationViewer> reader(String username, Long pageId) {
            return Optional.ofNullable(byName.get(username));
        }

        @Override
        public Long notificationTenant(String username, Long conversationTenant) {
            return conversationTenant;
        }
    }

    /** Keeps notifications instead of storing them (in a static list, since the bean is a transaction proxy). */
    static class Sent extends NotificationPublisher {
        static final List<String> LINES = Collections.synchronizedList(new ArrayList<>());

        Sent() {
            super(null, null);
        }

        @Override
        public int publish(NotificationRequest request, List<NotificationTarget> targets) {
            targets.forEach(t -> LINES.add(t.username() + ": " + request.title()));
            return targets.size();
        }
    }

    @Configuration
    @Import({MessagingStoreConfig.class, ConversationEvents.class, ConversationWatchers.class, WatcherNotifications.class})
    static class Config {
        @Bean MapReaders readers() { return new MapReaders(); }

        @Bean Sent publisher() { return new Sent(); }
    }

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired ConversationMerges merges;
    @Autowired ConversationWatchers watchers;
    @Autowired ConversationWatcherRepository rows;
    @Autowired WatcherNotifications notifications;
    @Autowired MapReaders readers;

    static ConversationViewer team(String name) {
        return new ConversationViewer(name, name + "@team.test", false, false, false, Set.of(SPACE), false, null,
                Optional.of(Set.of(TENANT)));
    }

    static ConversationViewer pageReader(String name) {
        return new ConversationViewer(name, name + "@team.test", false, false, false, Set.of(), true, SPACE,
                Optional.of(Set.of(TENANT)));
    }

    static ConversationViewer customer() {
        return new ConversationViewer("ann", "ann@example.test", false, false, true, Set.of(), false, null,
                Optional.of(Set.of(TENANT)));
    }

    @BeforeEach
    void setUp() {
        notifications.useExecutor(Runnable::run);
        readers.byName.clear();
        readers.byName.put("lea", team("lea"));
        readers.byName.put("max", pageReader("max"));
        readers.byName.put("ann", customer());
        readers.byName.put("eve", new ConversationViewer("eve", null, false, false, false, Set.of(999L), false, null,
                Optional.of(Set.of(TENANT))));
        Sent.LINES.clear();
    }

    String start(String subject) {
        return store.create(new NewConversation(SPACE, TENANT, subject, null, null, null, null,
                List.of(new NewParticipant("ann@example.test", "Ann", ParticipantRole.REQUESTER, true))), team("lea"))
                .conversation().getPublicRef();
    }

    NewEntry incoming(String text) {
        return new NewEntry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, null, null, List.of(), null, text, null, null,
                null, null, null);
    }

    @Test
    @DisplayName("Watchers hear about new entries they may read; the author and outsiders do not")
    void notifiesReaders() {
        String ref = start("Printer");
        watchers.watch(ref, "lea", null, ConversationWatcher.Level.ALL, team("lea"));
        watchers.watch(ref, "max", 42L, ConversationWatcher.Level.ALL, team("lea"));
        watchers.watch(ref, "ann", null, ConversationWatcher.Level.ALL, team("lea"));
        assertThrows(ConversationException.class,
                () -> watchers.watch(ref, "eve", null, ConversationWatcher.Level.ALL, team("lea")),
                "someone who cannot read the conversation cannot watch it");

        writer.add(ref, NewEntry.note("Internal: check the model"), team("lea"));
        assertEquals(List.of("max: Note in " + ref + ": Printer"), Sent.LINES,
                "the author is not told, the customer never hears of notes");
        Sent.LINES.clear();
        writer.add(ref, incoming("It jams again"), customer());
        assertEquals(Set.of("lea", "max"), names(), "the customer wrote it herself");
    }

    @Test
    @DisplayName("A watcher who lost access hears nothing; messages-only watchers skip notes")
    void rechecksAccess() {
        String ref = start("Access");
        watchers.watch(ref, "max", 42L, ConversationWatcher.Level.ALL, team("lea"));
        watchers.watch(ref, "lea", null, ConversationWatcher.Level.MESSAGES, team("lea"));
        readers.byName.put("max", new ConversationViewer("max", null, false, false, false, Set.of(), false, null,
                Optional.of(Set.of(TENANT))));
        writer.add(ref, NewEntry.note("after the page was taken away"), customerTeam());
        assertTrue(Sent.LINES.isEmpty(), Sent.LINES.toString());
        writer.add(ref, incoming("A message"), customer());
        assertEquals(Set.of("lea"), names());
    }

    @Test
    @DisplayName("Merging carries watchers to the target, splitting copies them; answers reach them there")
    void mergeAndSplit() {
        String a = start("First");
        String b = start("Second");
        watchers.watch(b, "max", 42L, ConversationWatcher.Level.ALL, team("lea"));
        merges.merge(b, a, team("lea"));
        writer.add(b, incoming("Reply to the merged one"), customer());
        assertEquals(Set.of("max"), names(), "a reply addressed to the old reference reaches the watcher");
        Sent.LINES.clear();
        var moved = writer.add(a, incoming("Separate question"), customer());
        var split = merges.split(a, List.of(moved.getEntryUid()), "Separate", team("lea"));
        assertEquals(1, rows.findByConversationIdOrderByIdAsc(split.getId()).size());
        Sent.LINES.clear();
        writer.add(split.getPublicRef(), incoming("More on the separate question"), customer());
        assertEquals(Set.of("max"), names());
    }

    ConversationViewer customerTeam() {
        return team("ops");
    }

    Set<String> names() {
        Set<String> out = new TreeSet<>();
        Sent.LINES.forEach(l -> out.add(l.substring(0, l.indexOf(':'))));
        return out;
    }
}
