package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ConversationParticipant;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.repository.ConversationRepository;
import ai.octryx.capisco.workflow.event.CoreEvents;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import org.springframework.beans.factory.ObjectProvider;
import org.springframework.stereotype.Component;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Passes on what happens in conversations: workspace events for workflows, watcher notifications, and watchers moved
 * by merges and splits. History events are left out, since workflows write those and would answer their own steps.
 */
@Component
public class ConversationEvents {

    private final ObjectProvider<WorkspaceEvents> events;
    private final ConversationRepository conversations;
    private final ObjectProvider<WatcherNotifications> notifications;
    private final ObjectProvider<ConversationWatchers> watchers;

    public ConversationEvents(ObjectProvider<WorkspaceEvents> events, ConversationRepository conversations,
                              ObjectProvider<WatcherNotifications> notifications,
                              ObjectProvider<ConversationWatchers> watchers) {
        this.events = events;
        this.conversations = conversations;
        this.notifications = notifications;
        this.watchers = watchers;
    }

    void entryAdded(Conversation c, ConversationEntry e) {
        if (e.getKind() == EntryKind.EVENT) return;
        notifications.ifAvailable(n -> n.entryAdded(c, e));
        Map<String, Object> data = new LinkedHashMap<>();
        data.put("conversation", c.getPublicRef());
        data.put("entryId", e.getEntryUid());
        data.put("kind", e.getKind().wire());
        data.put("visibility", e.getVisibility().name().toLowerCase(java.util.Locale.ROOT));
        data.put("author", e.getAuthorAddress() != null ? e.getAuthorAddress() : e.getAuthorUsername());
        data.put("channel", e.getChannel());
        data.put("subject", e.getSubject());
        publish(CoreEvents.ENTRY_ADDED, c, data, "entry:" + e.getEntryUid());
    }

    void participantAdded(Long conversationId, ConversationParticipant p) {
        conversations.findById(conversationId).ifPresent(c -> {
            Map<String, Object> data = new LinkedHashMap<>();
            data.put("conversation", c.getPublicRef());
            data.put("address", p.getAddress());
            data.put("role", p.getRole().name().toLowerCase(java.util.Locale.ROOT));
            data.put("external", p.isExternal());
            publish(CoreEvents.PARTICIPANT_ADDED, c, data, "participant:" + p.getId());
        });
    }

    void merged(Conversation from, Conversation into, String actor) {
        watchers.ifAvailable(w -> w.merged(from, into));
        publish(CoreEvents.MERGED, into, Map.of("conversation", into.getPublicRef(), "mergedFrom", from.getPublicRef(),
                "actor", String.valueOf(actor)), "merged:" + from.getId() + ":" + into.getId());
    }

    void split(Conversation from, Conversation into, List<String> entryIds, String actor) {
        watchers.ifAvailable(w -> w.split(from, into));
        publish(CoreEvents.SPLIT, into, Map.of("conversation", into.getPublicRef(), "splitFrom", from.getPublicRef(),
                "entries", entryIds, "actor", String.valueOf(actor)), "split:" + into.getId());
    }

    private void publish(String type, Conversation c, Map<String, Object> data, String key) {
        WorkspaceEvents target = events.getIfAvailable();
        if (target == null || c.getWorkspaceId() == null) return;
        target.publish(type, c.getWorkspaceId(), data, key);
    }
}
