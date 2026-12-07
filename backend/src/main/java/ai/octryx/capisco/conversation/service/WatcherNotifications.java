package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.access.ConversationReaders;
import ai.octryx.capisco.conversation.access.ConversationVisibility;
import ai.octryx.capisco.conversation.model.Conversation;
import ai.octryx.capisco.conversation.model.ConversationEntry;
import ai.octryx.capisco.conversation.model.ConversationWatcher;
import ai.octryx.capisco.conversation.model.EntryKind;
import ai.octryx.capisco.conversation.repository.ConversationWatcherRepository;
import ai.octryx.capisco.notification.*;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.*;
import java.util.concurrent.Executor;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Tells watchers about a new message or note once it is saved. Each watcher is checked as a reader at that moment
 * (roles, workspaces, tenants and the page they watch through), so someone who lost access hears nothing.
 */
@Component
public class WatcherNotifications {

    private static final Logger log = LoggerFactory.getLogger(WatcherNotifications.class);
    private static final int PREVIEW = 160;

    private final ConversationWatcherRepository watchers;
    private final ConversationStore store;
    private final ConversationReaders readers;
    private final NotificationPublisher publisher;
    private final TransactionTemplate reads;
    private Executor executor = Executors.newThreadPerTaskExecutor(Thread.ofVirtual().name("watcher-", 0).factory());

    public WatcherNotifications(ConversationWatcherRepository watchers, ConversationStore store,
                                ConversationReaders readers, NotificationPublisher publisher,
                                PlatformTransactionManager transactions) {
        this.watchers = watchers;
        this.store = store;
        this.readers = readers;
        this.publisher = publisher;
        this.reads = new TransactionTemplate(transactions);
        this.reads.setReadOnly(true);
    }

    void useExecutor(Executor executor) {
        this.executor = executor;
    }

    /** Schedules the notification for after the commit; history events and rolled back entries tell nobody. */
    void entryAdded(Conversation c, ConversationEntry e) {
        if (e.getKind() == EntryKind.EVENT) return;
        Runnable task = () -> executor.execute(() -> {
            try {
                notifyNow(c.getId(), e.getId());
            } catch (RuntimeException failure) {
                log.warn("Watchers of conversation {} not notified: {}", c.getPublicRef(), failure.getMessage());
            }
        });
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }

    /** Notifies every watcher who may read the entry now; returns their user names. */
    public List<String> notifyNow(long conversationId, long entryId) {
        List<NotificationTarget> targets = new ArrayList<>();
        NotificationRequest request = reads.execute(s -> {
            Conversation c = store.current(store.conversationById(conversationId));
            ConversationEntry e = store.entryById(entryId);
            Long page = null;
            for (ConversationWatcher w : watchers.findByConversationIdOrderByIdAsc(c.getId())) {
                if (w.getUsername().equals(e.getAuthorUsername())) continue;
                if (w.getLevel() == ConversationWatcher.Level.MESSAGES && e.getKind() == EntryKind.NOTE) continue;
                var reader = readers.reader(w.getUsername(), w.getPageId());
                if (reader.isEmpty()) continue;
                var open = store.openVisible(c, reader.get());
                if (open.isEmpty() || ConversationVisibility.visibleEntries(open.get().access(), List.of(e)).isEmpty()) continue;
                targets.add(new NotificationTarget(w.getUsername(), readers.notificationTenant(w.getUsername(),
                        c.getTenantId())));
                if (page == null) page = w.getPageId();
            }
            return targets.isEmpty() ? null : request(c, e, page);
        });
        if (request == null) return List.of();
        publisher.publish(request, targets);
        return targets.stream().map(NotificationTarget::username).toList();
    }

    private static NotificationRequest request(Conversation c, ConversationEntry e, Long page) {
        String what = switch (e.getKind()) {
            case NOTE -> "Note";
            case MESSAGE_OUT -> "Answer";
            default -> "Message";
        };
        String subject = c.getSubject() == null || c.getSubject().isBlank() ? c.getPublicRef() : c.getSubject();
        String body = e.getBodyText() == null ? "" : e.getBodyText().strip().replaceAll("\\s+", " ");
        String preview = body.length() > PREVIEW ? body.substring(0, PREVIEW) + "…" : body;
        String author = e.getAuthorName() != null ? e.getAuthorName() : String.valueOf(e.getAuthorAddress());
        String link = page == null ? "/" : "/appbuilder/" + page + "/view?conversation=" + c.getPublicRef();
        return new NotificationRequest(NotificationCategory.TASK, NotificationSeverity.INFO,
                ConversationStore.clip(what + " in " + c.getPublicRef() + ": " + subject, 200),
                author + ": " + preview, link, "conversation", c.getPublicRef());
    }

    @PreDestroy
    void shutdown() {
        if (executor instanceof ExecutorService service) service.shutdown();
    }
}
