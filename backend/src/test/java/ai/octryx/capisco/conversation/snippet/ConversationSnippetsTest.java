package ai.octryx.capisco.conversation.snippet;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.NewConversation;
import ai.octryx.capisco.conversation.service.NewParticipant;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Import;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(ConversationSnippetsTest.Config.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationSnippetsTest {

    @Configuration
    @Import({MessagingStoreConfig.class, ConversationSnippets.class})
    static class Config {
    }

    @Autowired ConversationSnippets snippets;
    @Autowired ConversationStore store;

    static ConversationViewer team(String name, long space) {
        return new ConversationViewer(name, name + "@team.test", false, false, false, Set.of(space), false, null,
                Optional.of(Set.of(7L)));
    }

    static final ConversationViewer PAGE_AGENT = new ConversationViewer("max", "max@team.test", false, false, false,
            Set.of(), true, 100L, Optional.of(Set.of(7L)));
    static final ConversationViewer CUSTOMER = new ConversationViewer("ann", "ann@example.test", false, false, true,
            Set.of(), false, null, Optional.of(Set.of(7L)));

    String start() {
        return store.create(new NewConversation(100L, 7L, "VPN broken", null, null, null, null,
                List.of(new NewParticipant("ann@example.test", "Ann Example", ParticipantRole.REQUESTER, true))),
                team("lea", 100)).conversation().getPublicRef();
    }

    ConversationSnippets.Draft draft(String name, String body, List<String> prompts, boolean personal) {
        return new ConversationSnippets.Draft(name, "en", body, prompts, personal);
    }

    @Test
    @DisplayName("Team snippets for the workspace's team, own ones only for their owner, none for outsiders")
    void whoSeesWhat() {
        var team = snippets.create(team("lea", 100), 100, draft("Greeting", "Hello {{requester.name}}", List.of(), false));
        var own = snippets.create(team("lea", 100), 100, draft("My sign-off", "Cheers, {{me.name}}", List.of(), true));
        assertTrue(names(snippets.available(team("lea", 100), 100)).containsAll(List.of("Greeting", "My sign-off")));
        var forMax = names(snippets.available(PAGE_AGENT, 100));
        assertTrue(forMax.contains("Greeting") && !forMax.contains("My sign-off"), "a page reader sees the team's only");
        assertTrue(snippets.available(team("bob", 200), 100).isEmpty(), "another workspace's team");
        assertTrue(snippets.available(CUSTOMER, 100).isEmpty(), "an outsider");
        assertThrows(ConversationException.class, () -> snippets.update(PAGE_AGENT, own.getId(),
                draft("x", "y", List.of(), true)), "nobody edits another's own snippet");
        assertThrows(ConversationException.class, () -> snippets.create(CUSTOMER, 100, draft("x", "y", List.of(), false)));
        assertNotNull(team.getId());
    }

    @Test
    @DisplayName("record.<field> names a record field of the conversation's object; an unknown one stays empty")
    void recordFields() {
        snippets.useRecords((workspace, type, key) -> workspace == 100L && "ticket".equals(type) && "T-7".equals(key)
                ? Map.of("priority", "High") : Map.of());
        String ref = store.create(new NewConversation(100L, 7L, "Printer", "OBJECT", "ticket", "T-7", null,
                List.of(new NewParticipant("ann@example.test", "Ann", ParticipantRole.REQUESTER, true))),
                team("lea", 100)).conversation().getPublicRef();
        var s = snippets.create(team("lea", 100), 100, draft("Priority", "Priority {{record.priority}}{{record.asset}}.",
                List.of(), false));
        assertEquals("Priority High.", snippets.render(PAGE_AGENT, s.getId(), ref, Map.of()));
        assertEquals("Priority .", snippets.render(PAGE_AGENT, s.getId(), start(), Map.of()), "no object, no values");
    }

    @Test
    @DisplayName("Placeholders are filled from a conversation the reader may read; prompts must be given")
    void render() {
        snippets.useClock(Clock.fixed(Instant.parse("2026-12-07T10:00:00Z"), ZoneOffset.UTC));
        String ref = start();
        var s = snippets.create(team("lea", 100), 100, draft("VPN reset",
                "Hello {{requester.name}},\nyour VPN token for {{prompt.device}} was reset ({{conversation.reference}}, {{today}}).",
                List.of("device"), false));
        String text = snippets.render(PAGE_AGENT, s.getId(), ref, Map.of("device", "Laptop 42"));
        assertEquals("Hello Ann Example,\nyour VPN token for Laptop 42 was reset (" + ref + ", 2026-12-07).", text);
        assertThrows(ConversationException.class, () -> snippets.render(PAGE_AGENT, s.getId(), ref, Map.of()),
                "the asked value is missing");
        assertThrows(ConversationException.class, () -> snippets.render(CUSTOMER, s.getId(), ref, Map.of("device", "x")),
                "a participant outside the team cannot use team snippets");
        assertThrows(ConversationException.class, () -> snippets.create(team("lea", 100), 100,
                draft("Bad", "Hi {{requester.password}}", List.of(), false)), "unknown placeholder");
        assertThrows(ConversationException.class, () -> snippets.create(team("lea", 100), 100,
                draft("Bad", "Hi {{prompt.other}}", List.of("device"), false)), "a prompt that is not asked");
    }

    @Test
    @DisplayName("Every save keeps the earlier text as a version")
    void versions() {
        var s = snippets.create(team("lea", 100), 100, draft("Closing", "Closed.", List.of(), false));
        snippets.update(team("lea", 100), s.getId(), draft("Closing", "We closed it.", List.of(), false));
        var updated = snippets.update(PAGE_AGENT, s.getId(), draft("Closing", "We closed your request.", List.of(), false));
        assertEquals(3, updated.getVersion());
        assertEquals(List.of("We closed it.", "Closed."), snippets.history(team("lea", 100), s.getId()).stream()
                .map(ConversationSnippetVersion::getBody).toList());
        snippets.delete(team("lea", 100), s.getId());
        assertFalse(names(snippets.available(team("lea", 100), 100)).contains("Closing"));
    }

    static List<String> names(List<ConversationSnippet> list) {
        return list.stream().map(ConversationSnippet::getName).toList();
    }

    @Test
    @DisplayName("me.name is the writer's first and last name, not the user name")
    void meIsShownByName() {
        snippets.useNames(new ai.octryx.capisco.conversation.service.PersonNames(null) {
            @Override public String of(String username) { return "max".equals(username) ? "Max Muster" : username; }
        });
        var s = snippets.create(team("lea", 100), 100, draft("Sign-off", "Regards, {{me.name}}", List.of(), false));
        assertEquals("Regards, Max Muster", snippets.render(PAGE_AGENT, s.getId(), start(), Map.of()));
    }
}
