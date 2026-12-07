package ai.octryx.capisco.conversation;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.service.ConversationMerges;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.ModuleConversations;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.AppendResult;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry;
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

@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class ModuleConversationsTest {

    @Autowired ModuleConversations gateway;
    @Autowired ConversationStore store;
    @Autowired ConversationMerges merges;
    @Autowired InboundAccountRepository accounts;

    long account(Long tenant, Long workspace) {
        InboundAccount a = new InboundAccount();
        a.setAdapterType("test");
        a.setName("Inbox " + workspace);
        a.setTenantId(tenant);
        a.setWorkspaceId(workspace);
        a.setCreatedAt(Instant.now());
        return accounts.save(a).getId();
    }

    static InboundEntry mail(long account, String id, List<String> references, String reference, String text) {
        return new InboundEntry("mail", account, id, references, reference, "Customer@Example.test", "Customer",
                List.of("support@team.test"), List.of("Colleague@Example.test"), "Question", text, null);
    }

    static ConversationViewer team(long workspace, long tenant) {
        return new ConversationViewer("agent", null, false, false, false, Set.of(workspace), false, null,
                Optional.of(Set.of(tenant)));
    }

    @Test
    @DisplayName("A mail without a display name shows its sender's address, not the module that stored it")
    void senderWithoutName() {
        long inbox = account(1L, 11L);
        AppendResult result = gateway.appendInbound(new InboundEntry("mail", inbox, "<noname@example.test>", List.of(),
                null, "Ann@Example.test", null, List.of("support@team.test"), List.of(), "Hi", "Hello", null));
        var open = store.open(result.conversationReference(), team(11L, 1L));
        assertEquals("ann@example.test", store.entries(open).getFirst().getAuthorName());
        assertEquals("ann@example.test", open.participants().getFirst().getDisplayName());
    }

    @Test
    @DisplayName("A new mail starts a conversation; replies thread by references, right to left, then by reference")
    void threading() {
        long inbox = account(1L, 10L);
        AppendResult first = gateway.appendInbound(mail(inbox, "<m1@example.test>", List.of(), null, "Hello"));
        assertTrue(first.createdConversation());
        AppendResult reply = gateway.appendInbound(mail(inbox, "<m2@example.test>",
                List.of("<m1@example.test>", "<unknown@example.test>"), null, "Again"));
        assertEquals(first.conversationReference(), reply.conversationReference());
        assertFalse(reply.createdConversation());
        AppendResult byReference = gateway.appendInbound(mail(inbox, "<m3@example.test>", List.of(),
                first.conversationReference().toLowerCase(), "Header lost"));
        assertEquals(first.conversationReference(), byReference.conversationReference());

        var open = store.open(first.conversationReference(), team(10L, 1L));
        List<ConversationEntry> entries = store.entries(open);
        assertEquals(3, entries.size());
        assertEquals(entries.get(0).getEntryUid(), entries.get(1).getParentUid(), "the referenced mail is the parent");
        assertTrue(open.participants().stream().anyMatch(p -> p.getAddress().equals("customer@example.test")
                && p.isExternal()));
        assertTrue(open.participants().stream().anyMatch(p -> p.getAddress().equals("colleague@example.test")));
    }

    @Test
    @DisplayName("The same message twice is stored once")
    void duplicates() {
        long inbox = account(1L, 11L);
        AppendResult first = gateway.appendInbound(mail(inbox, "<d1@example.test>", List.of(), null, "Once"));
        AppendResult again = gateway.appendInbound(mail(inbox, "<d1@example.test>", List.of("<d1@example.test>"),
                null, "Once"));
        assertTrue(again.duplicate());
        assertEquals(first.entryId(), again.entryId());
    }

    @Test
    @DisplayName("Threading never crosses tenant or workspace: a matching reference of another account starts anew")
    void scoped() {
        long support = account(1L, 12L);
        long sales = account(1L, 13L);
        long otherTenant = account(2L, 12L);
        AppendResult first = gateway.appendInbound(mail(support, "<s1@example.test>", List.of(), null, "Hello"));
        AppendResult sameRefSales = gateway.appendInbound(mail(sales, "<s2@example.test>",
                List.of("<s1@example.test>"), first.conversationReference(), "Cross"));
        assertTrue(sameRefSales.createdConversation());
        AppendResult sameRefTenant = gateway.appendInbound(mail(otherTenant, "<s3@example.test>",
                List.of("<s1@example.test>"), first.conversationReference(), "Cross"));
        assertTrue(sameRefTenant.createdConversation());
        assertTrue(gateway.resolveReference(sales, first.conversationReference()).isEmpty());
    }

    @Test
    @DisplayName("After a split a reply to the moved message goes to the new conversation, after a merge to the target")
    void splitAndMergeKeepReplies() {
        long inbox = account(1L, 14L);
        var team = team(14L, 1L);
        AppendResult a = gateway.appendInbound(mail(inbox, "<x1@example.test>", List.of(), null, "Topic one"));
        AppendResult b = gateway.appendInbound(mail(inbox, "<x2@example.test>", List.of("<x1@example.test>"), null,
                "Topic two"));
        var split = merges.split(a.conversationReference(), List.of(b.entryId()), "Topic two", team);
        AppendResult replyToMoved = gateway.appendInbound(mail(inbox, "<x3@example.test>",
                List.of("<x1@example.test>", "<x2@example.test>"), null, "More on two"));
        assertEquals(split.getPublicRef(), replyToMoved.conversationReference());

        AppendResult other = gateway.appendInbound(mail(inbox, "<y1@example.test>", List.of(), null, "Separate"));
        merges.merge(other.conversationReference(), a.conversationReference(), team);
        AppendResult byOldRef = gateway.appendInbound(mail(inbox, "<y2@example.test>", List.of(),
                other.conversationReference(), "Old subject reference"));
        assertEquals(a.conversationReference(), byOldRef.conversationReference());
        assertEquals(List.of("Topic one", "Separate", "Old subject reference"),
                gateway.publicHistory(inbox, a.conversationReference()).stream().map(e -> e.bodyText()).toList(),
                "public history leaves out the merge event");
    }
}
