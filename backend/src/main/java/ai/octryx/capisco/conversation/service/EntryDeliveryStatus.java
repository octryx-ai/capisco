package ai.octryx.capisco.conversation.service;

import ai.octryx.capisco.conversation.repository.ConversationEntryRepository;
import ai.octryx.capisco.outbox.OutboxStatusChanged;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.event.TransactionalEventListener;

/** Mirrors the outbox status of an outgoing message onto its entry once the status change is committed. */
@Component
public class EntryDeliveryStatus {

    private final ConversationEntryRepository entries;

    public EntryDeliveryStatus(ConversationEntryRepository entries) {
        this.entries = entries;
    }

    @TransactionalEventListener(fallbackExecution = true)
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void onStatusChanged(OutboxStatusChanged change) {
        if (change.sourceEntryUid() == null) return;
        entries.findByEntryUid(change.sourceEntryUid()).ifPresent(e -> {
            e.setDeliveryStatus(change.to().name());
            entries.save(e);
        });
    }
}
