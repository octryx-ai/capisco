package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.AppendResult;
import ai.octryx.capisco.moduleapi.messaging.ConversationGateway;
import ai.octryx.capisco.moduleapi.messaging.InboundEntry;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * The conversation store for modules, always acting for one inbound account and never outside its tenant and
 * workspace. Threading tries the referenced external ids right to left, then the conversation reference, and else
 * starts a new conversation.
 */
@Service
@Transactional
public class ModuleConversations implements ConversationGateway {

    private final InboundAccountRepository accounts;
    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;

    public ModuleConversations(InboundAccountRepository accounts, ConversationStore store, ConversationWriter writer,
                               ConversationRepository conversations, ConversationEntryRepository entries) {
        this.accounts = accounts;
        this.store = store;
        this.writer = writer;
        this.conversations = conversations;
        this.entries = entries;
    }

    @Override
    public AppendResult appendInbound(InboundEntry in) {
        InboundAccount account = account(in.accountId());
        ConversationViewer actor = actor(account);
        String channel = in.channel() == null || in.channel().isBlank() ? account.getAdapterType() : in.channel().trim();
        ConversationEntry parent = null;
        OpenConversation target = null;
        List<String> refs = new ArrayList<>(in.references());
        Collections.reverse(refs);
        for (String ref : refs) {
            for (ConversationEntry known : entries.findByChannelAndExternalId(channel, ref)) {
                Optional<OpenConversation> open = inScope(conversations.findById(known.getConversationId()), account, actor);
                if (open.isPresent()) {
                    target = open.get();
                    parent = known;
                    break;
                }
            }
            if (target != null) break;
        }
        if (target == null && in.conversationReference() != null) {
            target = inScope(store.resolve(in.conversationReference()), account, actor).orElse(null);
        }
        boolean created = false;
        if (target == null) {
            target = store.create(new NewConversation(account.getWorkspaceId(), account.getTenantId(), in.subject(),
                    null, null, null, channel, List.of()), actor);
            created = true;
        }
        if (in.externalId() != null) {
            Long id = target.conversation().getId();
            Optional<ConversationEntry> seen = entries.findByChannelAndExternalId(channel, in.externalId()).stream()
                    .filter(e -> e.getConversationId().equals(id)).findFirst();
            if (seen.isPresent()) {
                return new AppendResult(target.conversation().getPublicRef(), seen.get().getEntryUid(), false, true);
            }
        }
        List<String> recipients = new ArrayList<>(in.to());
        recipients.addAll(in.cc());
        ConversationEntry entry = writer.add(target, new NewEntry(EntryKind.MESSAGE_IN, EntryVisibility.PUBLIC,
                in.fromName(), in.fromAddress(), recipients, in.subject(), in.bodyText(), in.bodyHtml(),
                parent == null ? null : parent.getEntryUid(), channel, in.externalId(), null), actor);
        for (String cc : in.cc()) {
            if (ConversationStore.address(cc) != null) {
                store.join(target.conversation().getId(), new NewParticipant(cc, null, ParticipantRole.CC, true));
            }
        }
        return new AppendResult(target.conversation().getPublicRef(), entry.getEntryUid(), created, false);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<String> resolveReference(long accountId, String reference) {
        InboundAccount account = account(accountId);
        return inScope(store.resolve(reference), account, actor(account)).map(o -> o.conversation().getPublicRef());
    }

    @Override
    @Transactional(readOnly = true)
    public List<PublicEntry> publicHistory(long accountId, String reference) {
        InboundAccount account = account(accountId);
        OpenConversation open = inScope(store.resolve(reference), account, actor(account))
                .orElseThrow(ConversationException::notFound);
        return store.entries(open).stream().filter(ConversationVisibility::isPublic)
                .map(e -> new PublicEntry(e.getEntryUid(), e.getExternalId(), e.getKind().wire(), e.getAuthorName(),
                        e.getSubject(), e.getBodyText())).toList();
    }

    private InboundAccount account(long accountId) {
        return accounts.findById(accountId).orElseThrow(() -> new IllegalArgumentException("Unknown account " + accountId));
    }

    private static ConversationViewer actor(InboundAccount account) {
        Optional<Set<Long>> tenants = account.getTenantId() == null ? Optional.empty()
                : Optional.of(Set.of(account.getTenantId()));
        return ConversationViewer.actingFor("module:" + account.getAdapterType(), account.getWorkspaceId(), tenants);
    }

    /** Only conversations of exactly the account's tenant and workspace, followed past merges. */
    private Optional<OpenConversation> inScope(Optional<Conversation> found, InboundAccount account,
                                               ConversationViewer actor) {
        return found.map(store::current)
                .filter(c -> Objects.equals(c.getTenantId(), account.getTenantId())
                        && Objects.equals(c.getWorkspaceId(), account.getWorkspaceId()))
                .flatMap(c -> store.openVisible(c, actor));
    }
}
