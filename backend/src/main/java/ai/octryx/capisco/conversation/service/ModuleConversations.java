package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ConversationParticipant;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.model.EntryVisibility;
import ai.octryx.capisco.conversation.model.ParticipantRole;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * The conversation store for modules, always acting for one inbound account (or, to send, one workspace) and never
 * outside its tenant and workspace. Threading tries the referenced external ids right to left, then the conversation
 * reference, and else starts a new conversation, unless the module placed the entry itself.
 */
@Service
@Transactional
public class ModuleConversations implements ConversationGateway {

    private final InboundAccountRepository accounts;
    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;
    private final ModuleConversationFiles files;
    private final ModuleConversationSends sends;

    public ModuleConversations(InboundAccountRepository accounts, ConversationStore store, ConversationWriter writer,
                               ConversationRepository conversations, ConversationEntryRepository entries,
                               ModuleConversationFiles files, ModuleConversationSends sends) {
        this.accounts = accounts;
        this.store = store;
        this.writer = writer;
        this.conversations = conversations;
        this.entries = entries;
        this.files = files;
        this.sends = sends;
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
        if (in.placement() == InboundEntry.Placement.INTO) {
            target = inScope(store.resolve(in.conversationReference()), account, actor)
                    .orElseThrow(ConversationException::notFound);
        }
        if (in.placement() != InboundEntry.Placement.NEW) {
            for (String ref : refs) {
                for (ConversationEntry known : entries.findByChannelAndExternalId(channel, ref)) {
                    Optional<OpenConversation> open = inScope(conversations.findById(known.getConversationId()),
                            account, actor);
                    boolean fits = open.isPresent() && (target == null
                            || open.get().conversation().getId().equals(target.conversation().getId()));
                    if (fits && ConversationVisibility.isPublic(known)) {
                        target = open.get();
                        parent = known;
                        break;
                    }
                }
                if (parent != null) break;
            }
        }
        if (target == null && in.placement() == InboundEntry.Placement.THREAD && in.conversationReference() != null) {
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
        List<String> stored = files.storeReceived(entry, in.attachments(), actor.username());
        return new AppendResult(target.conversation().getPublicRef(), entry.getEntryUid(), created, false, stored);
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
        return ModuleConversationSends.publicEntries(store.entries(open));
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> locate(long accountId, String channel, String externalId) {
        if (externalId == null || externalId.isBlank()) return List.of();
        InboundAccount account = account(accountId);
        ConversationViewer actor = actor(account);
        LinkedHashSet<String> found = new LinkedHashSet<>();
        for (ConversationEntry known : entries.findByChannelAndExternalId(channel, externalId.trim())) {
            inScope(conversations.findById(known.getConversationId()), account, actor)
                    .ifPresent(o -> found.add(o.conversation().getPublicRef()));
        }
        return List.copyOf(found);
    }

    @Override
    @Transactional(readOnly = true)
    public List<String> participants(long accountId, String reference) {
        InboundAccount account = account(accountId);
        return inScope(store.resolve(reference), account, actor(account))
                .map(o -> o.participants().stream().map(ConversationParticipant::getAddress).toList())
                .orElse(List.of());
    }

    @Override
    public void recordEvent(long accountId, String reference, String eventType, String text) {
        InboundAccount account = account(accountId);
        ConversationViewer actor = actor(account);
        OpenConversation open = inScope(store.resolve(reference), account, actor)
                .orElseThrow(ConversationException::notFound);
        String type = eventType == null || eventType.isBlank() ? "module" : eventType.strip();
        writer.event(open.conversation(), ConversationStore.clip(type, 60), ConversationStore.clip(text, 4000),
                actor.username());
    }

    @Override
    public Optional<ReplyContext> replyContext(long workspaceId, String reference) {
        return sends.replyContext(workspaceId, reference);
    }

    @Override
    public Map<String, String> recordFields(long workspaceId, String reference) {
        return sends.recordFields(workspaceId, reference);
    }

    @Override
    public OutboundEntry.Sent appendOutbound(OutboundEntry entry) {
        return sends.appendOutbound(entry);
    }

    @Override
    public boolean updateDelivery(long workspaceId, String entryId, String status, String eventText) {
        return sends.updateDelivery(workspaceId, entryId, status, eventText);
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<FileContent> attachment(long workspaceId, String fileId) {
        return files.readForWorkspace(workspaceId, fileId);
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
