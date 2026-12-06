package ai.octryx.capisco.outbox;

import ai.octryx.capisco.messaging.MessageChannels;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/**
 * The transactional outbox: {@link #enqueue} joins the caller's transaction, so a message is queued exactly when the
 * business write commits. Decisions on uncertain or failed messages are explicit and recorded.
 */
@Service
public class OutboxService {

    /** What a person decides for a message the worker could not finish. */
    public enum Decision { RESEND, MARK_SENT, CANCEL }

    public record Request(Long tenantId, String channel, String idempotencyKey, Map<String, Object> payload,
                          List<String> recipients, String sourceEntryUid, String createdBy) {
    }

    public record Detail(OutboxMessage message, List<OutboxRecipient> recipients) {
    }

    private final OutboxMessageRepository messages;
    private final OutboxRecipientRepository recipients;
    private final MessageChannels channels;
    private final OutboxSettings settings;
    private final ApplicationEventPublisher events;
    private final ObjectMapper json;
    private Clock clock = Clock.systemUTC();

    public OutboxService(OutboxMessageRepository messages, OutboxRecipientRepository recipients,
                         MessageChannels channels, OutboxSettings settings, ApplicationEventPublisher events,
                         ObjectMapper json) {
        this.messages = messages;
        this.recipients = recipients;
        this.channels = channels;
        this.settings = settings;
        this.events = events;
        this.json = json;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    /** Queues a message; the same channel and key return the message already queued. */
    @Transactional
    public long enqueue(Request request) {
        String channel = request.channel() == null ? "" : request.channel().trim();
        String key = request.idempotencyKey() == null ? "" : request.idempotencyKey().trim();
        if (channels.find(channel).isEmpty()) throw new IllegalArgumentException("Unknown channel: " + channel);
        if (key.isEmpty() || key.length() > 200) throw new IllegalArgumentException("An idempotency key is required");
        Optional<OutboxMessage> existing = messages.findByChannelAndIdempotencyKey(channel, key);
        if (existing.isPresent()) return existing.get().getId();
        List<String> addresses = normalised(request.recipients());
        if (addresses.isEmpty()) throw new IllegalArgumentException("A message needs at least one recipient");
        Instant now = clock.instant();
        OutboxMessage message = new OutboxMessage();
        message.setTenantId(request.tenantId());
        message.setChannel(channel);
        message.setIdempotencyKey(key);
        message.setPayload(write(request.payload()));
        message.setMaxAttempts(settings.maxAttempts());
        message.setNextAttemptAt(now);
        message.setSourceEntryUid(request.sourceEntryUid());
        message.setCreatedBy(request.createdBy());
        message.setCreatedAt(now);
        message.setUpdatedAt(now);
        OutboxMessage saved = messages.save(message);
        for (String address : addresses) {
            OutboxRecipient recipient = new OutboxRecipient();
            recipient.setMessageId(saved.getId());
            recipient.setAddress(address);
            recipients.save(recipient);
        }
        return saved.getId();
    }

    @Transactional(readOnly = true)
    public List<OutboxMessage> list(Collection<OutboxStatus> statuses, int limit) {
        var page = PageRequest.of(0, Math.max(1, Math.min(limit, 500)));
        return statuses == null || statuses.isEmpty() ? messages.findAllByOrderByIdDesc(page)
                : messages.findByStatusInOrderByIdDesc(statuses, page);
    }

    @Transactional(readOnly = true)
    public Optional<Detail> detail(long id) {
        return messages.findById(id).map(m -> new Detail(m, recipients.findByMessageIdOrderByIdAsc(id)));
    }

    /** Resend or mark sent applies to uncertain and failed messages; cancel also to pending ones. */
    @Transactional
    public OutboxMessage decide(long id, Decision decision, String username) {
        OutboxMessage message = messages.findById(id).orElseThrow(() -> new NoSuchElementException("outbox.unknown"));
        OutboxStatus before = message.getStatus();
        boolean open = before == OutboxStatus.UNCERTAIN || before == OutboxStatus.FAILED;
        Instant now = clock.instant();
        List<OutboxRecipient> lines = recipients.findByMessageIdOrderByIdAsc(id);
        switch (decision) {
            case RESEND -> {
                if (!open) throw new IllegalStateException("outbox.notResendable");
                lines.stream().filter(r -> r.getStatus() == RecipientStatus.UNCERTAIN || r.open())
                        .forEach(r -> reopen(r, now));
                message.setStatus(OutboxStatus.PENDING);
                message.setNextAttemptAt(now);
                message.setMaxAttempts(message.getAttempts() + settings.maxAttempts());
            }
            case MARK_SENT -> {
                if (before != OutboxStatus.UNCERTAIN) throw new IllegalStateException("outbox.notUncertain");
                lines.stream().filter(r -> r.getStatus() == RecipientStatus.UNCERTAIN).forEach(r -> {
                    r.setStatus(RecipientStatus.ACCEPTED);
                    r.setDetail("Marked as sent by " + username);
                    r.setUpdatedAt(now);
                });
                message.setStatus(OutboxOutcomes.next(lines, message.getAttempts(), message.getAttempts()));
            }
            case CANCEL -> {
                if (!open && before != OutboxStatus.PENDING) throw new IllegalStateException("outbox.notCancellable");
                message.setStatus(OutboxStatus.CANCELLED);
            }
        }
        message.setLastError(OutboxOutcomes.clip(decision + " by " + username));
        message.setUpdatedAt(now);
        recipients.saveAll(lines);
        OutboxMessage saved = messages.save(message);
        events.publishEvent(new OutboxStatusChanged(id, message.getChannel(), message.getSourceEntryUid(),
                message.getTenantId(), before, saved.getStatus()));
        return saved;
    }

    private static void reopen(OutboxRecipient recipient, Instant now) {
        recipient.setStatus(null);
        recipient.setDetail(null);
        recipient.setUpdatedAt(now);
    }

    private static List<String> normalised(List<String> addresses) {
        if (addresses == null) return List.of();
        LinkedHashSet<String> out = new LinkedHashSet<>();
        for (String address : addresses) {
            if (address == null || address.isBlank()) continue;
            String clean = address.trim().toLowerCase(Locale.ROOT);
            if (clean.length() > 320 || clean.chars().anyMatch(c -> c < 0x20 || c == 0x7f)) {
                throw new IllegalArgumentException("Invalid recipient");
            }
            out.add(clean);
        }
        return List.copyOf(out);
    }

    private String write(Map<String, Object> payload) {
        try {
            return json.writeValueAsString(payload == null ? Map.of() : payload);
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("The payload is not JSON", e);
        }
    }
}
