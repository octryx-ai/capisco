package ai.octryx.capisco.conversation.search;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.service.*;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;

import javax.sql.DataSource;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ConversationSearchTest {

    @Autowired ConversationStore store;
    @Autowired ConversationWriter writer;
    @Autowired DataSource dataSource;

    static ConversationViewer team(long space) {
        return new ConversationViewer("lea", "lea@team.test", false, false, false, Set.of(space), false, null,
                Optional.of(Set.of(7L)));
    }

    static ConversationViewer customer(String address) {
        return new ConversationViewer("ann", address, false, false, true, Set.of(), false, null, Optional.of(Set.of(7L)));
    }

    ConversationSearch search() {
        return new ConversationSearch(new SqlTextSearch(new org.springframework.jdbc.core.namedparam
                .NamedParameterJdbcTemplate(dataSource), false), store);
    }

    static final ConversationViewer ADMIN = new ConversationViewer("root", "root@team.test", true, false, false,
            Set.of(), false, null, Optional.empty());

    String start(long space, long tenant, String subject, String requester) {
        return store.create(new NewConversation(space, tenant, subject, null, null, null, null,
                List.of(new NewParticipant(requester, null, ParticipantRole.REQUESTER, true))), ADMIN)
                .conversation().getPublicRef();
    }

    void in(String ref, String text) {
        writer.add(ref, new NewEntry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC, null, null, List.of(), null, text,
                null, null, null, null, null), ADMIN);
    }

    @Test
    @DisplayName("Hits only where the reader may read: own workspace, own conversations, public entries for customers")
    void visibilityScoped() {
        String printer = start(100, 7, "Printer offline", "ann@example.test");
        in(printer, "The printer on floor 2 is offline again");
        writer.add(printer, NewEntry.note("Printer toner secret supplier price"), ADMIN);
        String other = start(200, 7, "Printer in sales", "bob@example.test");
        in(other, "Sales printer jams");
        String otherTenant = start(100, 8, "Printer elsewhere", "cy@example.test");
        writer.add(otherTenant, NewEntry.note("printer note in tenant 8"), ADMIN);

        var forTeam = search().search(team(100), "printer", null, 20);
        assertEquals(List.of(printer), forTeam.hits().stream().map(ConversationSearch.Hit::conversation).toList(),
                "not the sales workspace, not tenant 8");
        assertEquals(2, forTeam.hits().getFirst().matches(), "the message and the note");
        assertEquals(Map.of("in", 1, "note", 1), forTeam.kinds());
        assertTrue(forTeam.hits().getFirst().snippet().contains("«"), forTeam.hits().getFirst().snippet());

        var forAnn = search().search(customer("ann@example.test"), "printer", null, 20);
        assertEquals(1, forAnn.hits().size());
        assertEquals(1, forAnn.hits().getFirst().matches(), "the internal note is not found by the customer");
        assertTrue(search().search(customer("ann@example.test"), "supplier", null, 20).hits().isEmpty());
        assertTrue(search().search(customer("bob@example.test"), "offline", null, 20).hits().isEmpty());

        assertEquals(1, search().search(team(100), "printer", "note", 20).hits().getFirst().matches(), "kind filter");
        assertTrue(search().search(team(100), "p", null, 20).hits().isEmpty(), "too short to search");
    }

    @Test
    @DisplayName("Excerpts mark the match and stay short")
    void excerpt() {
        String text = "x".repeat(300) + " Printer " + "y".repeat(300);
        String e = SqlTextSearch.excerpt(text, "printer");
        assertTrue(e.contains("«Printer»"));
        assertTrue(e.length() < 260, String.valueOf(e.length()));
    }
}
