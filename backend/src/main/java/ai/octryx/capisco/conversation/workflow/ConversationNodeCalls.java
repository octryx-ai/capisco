package ai.octryx.capisco.conversation.workflow;

import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.conversation.service.ConversationException;
import ai.octryx.capisco.conversation.service.ConversationStore;
import ai.octryx.capisco.conversation.service.ConversationWriter;
import ai.octryx.capisco.conversation.service.NewEntry;
import ai.octryx.capisco.conversation.service.OpenConversation;
import ai.octryx.capisco.moduleapi.workflow.NodeCall;
import ai.octryx.capisco.tenant.TenantContextService;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

import java.util.*;

/**
 * What the conversation nodes share: they act for the workflow's workspace within the tenants of the user the run
 * acts for, and find the conversation by reference or by the entry being answered.
 */
@Component
public class ConversationNodeCalls {

    private final ConversationStore store;
    private final ConversationWriter writer;
    private final ConversationRepository conversations;
    private final ConversationEntryRepository entries;
    private final TenantContextService tenants;

    public ConversationNodeCalls(ConversationStore store, ConversationWriter writer,
                                 ConversationRepository conversations, ConversationEntryRepository entries,
                                 TenantContextService tenants) {
        this.store = store;
        this.writer = writer;
        this.conversations = conversations;
        this.entries = entries;
        this.tenants = tenants;
    }

    /** Writes the entry in one transaction with its outbox message and returns the node result. */
    @Transactional
    public Map<String, Object> write(NodeCall call, NewEntry entry) {
        ConversationViewer actor = actor(call);
        OpenConversation open = open(call, actor);
        ConversationEntry saved = writer.add(open, entry, actor);
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("entryId", saved.getEntryUid());
        result.put("conversation", open.conversation().getPublicRef());
        result.put("deliveryStatus", saved.getDeliveryStatus());
        return result;
    }

    public ConversationViewer actor(NodeCall call) {
        Optional<Set<Long>> scope;
        if (call.username() == null || "system".equals(call.username()) || tenants.getCurrentUsername() == null) {
            scope = Optional.empty();
        } else {
            try {
                scope = tenants.visibleTenantIds();
            } catch (AccessDeniedException none) {
                scope = Optional.of(Set.of());
            }
        }
        return ConversationViewer.actingFor(call.username(), call.workspaceId(), scope);
    }

    private OpenConversation open(NodeCall call, ConversationViewer actor) {
        String reference = call.text("conversation").trim();
        if (!reference.isEmpty()) return store.open(reference, actor);
        String entryId = call.text("entryId").trim();
        if (entryId.isEmpty()) {
            throw ConversationException.invalid("conversation.nodeTarget", "Name the conversation or the entry answered");
        }
        return entries.findByEntryUid(entryId).flatMap(e -> conversations.findById(e.getConversationId()))
                .flatMap(c -> store.openVisible(store.current(c), actor))
                .orElseThrow(ConversationException::notFound);
    }

    /** A list setting from a list value or text separated by commas or semicolons. */
    public static List<String> list(Object value) {
        if (value instanceof Collection<?> items) {
            return items.stream().filter(Objects::nonNull).map(String::valueOf).map(String::trim)
                    .filter(s -> !s.isEmpty()).toList();
        }
        if (value == null) return List.of();
        return Arrays.stream(String.valueOf(value).split("[,;]")).map(String::trim).filter(s -> !s.isEmpty()).toList();
    }
}
