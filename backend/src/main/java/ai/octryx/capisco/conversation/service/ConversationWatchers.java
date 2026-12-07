package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationReaders;
import ai.octryx.capisco.conversation.access.ConversationViewer;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationWatcher;
import ai.octryx.capisco.conversation.repository.ConversationWatcherRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Optional;

/**
 * Who watches which conversation. Adding a watcher needs a reader who may write the conversation, and the watcher
 * must be able to read it then; merges carry watchers along and a split copies them.
 */
@Service
public class ConversationWatchers {

    private final ConversationStore store;
    private final ConversationWatcherRepository watchers;
    private final ConversationReaders readers;

    public ConversationWatchers(ConversationStore store, ConversationWatcherRepository watchers,
                                ConversationReaders readers) {
        this.store = store;
        this.watchers = watchers;
        this.readers = readers;
    }

    /** Adds or updates the watcher; {@code actor} must be on the team, the watcher must be able to read it. */
    @Transactional
    public ConversationWatcher watch(String reference, String username, Long pageId, ConversationWatcher.Level level,
                                     ConversationViewer actor) {
        OpenConversation open = store.open(reference, actor);
        if (!open.full()) throw ConversationException.forbidden("conversation.watchNotAllowed", "Only the team adds watchers");
        String name = username == null ? "" : username.strip();
        ConversationViewer reader = readers.reader(name, pageId)
                .orElseThrow(() -> ConversationException.invalid("conversation.watchUser", "Unknown user"));
        Conversation c = open.conversation();
        if (store.openVisible(c, reader).isEmpty()) {
            throw ConversationException.invalid("conversation.watchUnreadable", "This user cannot read the conversation");
        }
        ConversationWatcher row = watchers.findByConversationIdAndUsername(c.getId(), reader.username())
                .orElseGet(ConversationWatcher::new);
        row.setConversationId(c.getId());
        row.setUsername(reader.username());
        row.setPageId(pageId);
        row.setLevel(level == null ? ConversationWatcher.Level.ALL : level);
        row.setAddedBy(actor.username());
        row.setAddedAt(store.now());
        return watchers.save(row);
    }

    /** Removes the watcher; returns whether there was one. */
    @Transactional
    public boolean stop(String reference, String username, ConversationViewer actor) {
        OpenConversation open = store.open(reference, actor);
        boolean self = username != null && username.equals(actor.username());
        if (!open.full() && !self) throw ConversationException.forbidden("conversation.watchNotAllowed", "Only the team removes watchers");
        Optional<ConversationWatcher> row = watchers.findByConversationIdAndUsername(open.conversation().getId(), username);
        row.ifPresent(watchers::delete);
        return row.isPresent();
    }

    @Transactional(readOnly = true)
    public List<ConversationWatcher> of(OpenConversation open) {
        return watchers.findByConversationIdOrderByIdAsc(open.conversation().getId());
    }

    /** A merge moves the source's watchers to the target, keeping a watcher the target already has. */
    void merged(Conversation from, Conversation into) {
        for (ConversationWatcher w : watchers.findByConversationIdOrderByIdAsc(from.getId())) {
            if (watchers.findByConversationIdAndUsername(into.getId(), w.getUsername()).isPresent()) {
                watchers.delete(w);
            } else {
                w.setConversationId(into.getId());
                watchers.save(w);
            }
        }
    }

    /** A split gives the new conversation the same watchers. */
    void split(Conversation from, Conversation into) {
        for (ConversationWatcher w : watchers.findByConversationIdOrderByIdAsc(from.getId())) {
            ConversationWatcher copy = new ConversationWatcher();
            copy.setConversationId(into.getId());
            copy.setUsername(w.getUsername());
            copy.setPageId(w.getPageId());
            copy.setLevel(w.getLevel());
            copy.setAddedBy(w.getAddedBy());
            copy.setAddedAt(store.now());
            watchers.save(copy);
        }
    }
}
