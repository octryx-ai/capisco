package ai.octryx.capisco.outbox;

import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.messaging.MessageChannels;
import ai.octryx.capisco.moduleapi.channel.DeliveryReport;
import ai.octryx.capisco.moduleapi.channel.MessageChannel;
import ai.octryx.capisco.moduleapi.channel.OutboundMessage;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.data.domain.PageRequest;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.UUID;

/**
 * Sends due outbox messages: claims each under a lease, calls its channel outside any transaction and records the
 * report per recipient. A lease that runs out while sending means the outcome is unknown, so the message turns
 * UNCERTAIN unless the channel declares a resend safe.
 */
@Component
public class OutboxWorker {

    private static final Logger log = LoggerFactory.getLogger(OutboxWorker.class);

    private final OutboxMessageRepository messages;
    private final OutboxRecipientRepository recipients;
    private final MessageChannels channels;
    private final OutboxSettings settings;
    private final ApplicationEventPublisher events;
    private final ObjectMapper json;
    private final TransactionTemplate writes;
    private final String owner = "outbox-" + UUID.randomUUID();
    private InstanceRole instance;
    private Clock clock = Clock.systemUTC();

    public OutboxWorker(OutboxMessageRepository messages, OutboxRecipientRepository recipients,
                        MessageChannels channels, OutboxSettings settings, ApplicationEventPublisher events,
                        ObjectMapper json, PlatformTransactionManager transactions) {
        this.messages = messages;
        this.recipients = recipients;
        this.channels = channels;
        this.settings = settings;
        this.events = events;
        this.json = json;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Autowired(required = false)
    void setInstance(InstanceRole instance) {
        this.instance = instance;
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.outbox.poll-ms:5000}", initialDelayString = "${app.outbox.initial-delay-ms:20000}")
    public void poll() {
        if (instance != null && !instance.runsJobs()) return;
        try {
            runOnce();
        } catch (RuntimeException e) {
            log.error("Outbox run failed: {}", e.getMessage(), e);
        }
    }

    /** One pass: recover expired leases, then send what is due; returns how many messages were sent. */
    public int runOnce() {
        for (Long id : messages.expiredLeaseIds(clock.instant())) writes.executeWithoutResult(s -> recover(id));
        if (channels.ids().isEmpty()) return 0;
        List<Long> due = messages.dueIds(clock.instant(), channels.ids(), PageRequest.of(0, settings.batchSize()));
        int sent = 0;
        for (Long id : due) {
            Instant now = clock.instant();
            Integer claimed = writes.execute(s -> messages.claim(id, owner, now.plus(settings.lease()), now));
            if (claimed != null && claimed == 1) {
                publish(id, OutboxStatus.PENDING, OutboxStatus.SENDING);
                send(id);
                sent++;
            }
        }
        return sent;
    }

    private void send(long id) {
        OutboundMessage outbound = writes.execute(s -> outbound(id));
        if (outbound == null) return;
        MessageChannel channel = channels.find(outbound.channel()).orElseThrow();
        DeliveryReport report;
        try {
            report = channel.send(outbound);
        } catch (Exception e) {
            report = DeliveryReport.all(outbound.recipients(), RecipientStatus.DEFERRED, e.getMessage());
        }
        DeliveryReport finalReport = report == null ? new DeliveryReport(List.of()) : report;
        writes.executeWithoutResult(s -> record(id, finalReport));
    }

    private OutboundMessage outbound(long id) {
        OutboxMessage m = messages.findById(id).orElse(null);
        if (m == null) return null;
        List<String> open = recipients.findByMessageIdOrderByIdAsc(id).stream()
                .filter(OutboxRecipient::open).map(OutboxRecipient::getAddress).toList();
        return new OutboundMessage(id, m.getChannel(), m.getIdempotencyKey(), m.getTenantId(), payload(m), open,
                m.getAttempts());
    }

    /** Writes the report only while this worker still holds the lease; a lost lease was already made uncertain. */
    private void record(long id, DeliveryReport report) {
        OutboxMessage m = messages.findById(id).orElse(null);
        if (m == null || m.getStatus() != OutboxStatus.SENDING || !owner.equals(m.getLeaseOwner())) {
            log.warn("Outbox message {}: the lease was lost while sending; the report is not recorded", id);
            return;
        }
        Instant now = clock.instant();
        List<OutboxRecipient> all = recipients.findByMessageIdOrderByIdAsc(id);
        OutboxOutcomes.apply(report, all.stream().filter(OutboxRecipient::open).toList(), now);
        OutboxStatus next = OutboxOutcomes.next(all, m.getAttempts(), m.getMaxAttempts());
        finish(m, next, now, all.stream().filter(r -> r.getStatus() != RecipientStatus.ACCEPTED)
                .map(r -> r.getAddress() + ": " + r.getDetail()).findFirst().orElse(null));
        if (next == OutboxStatus.PENDING) m.setNextAttemptAt(now.plus(settings.backoff(m.getAttempts())));
        recipients.saveAll(all);
        messages.save(m);
        publish(id, OutboxStatus.SENDING, next);
    }

    private void recover(long id) {
        OutboxMessage m = messages.findById(id).orElse(null);
        Instant now = clock.instant();
        if (m == null || m.getStatus() != OutboxStatus.SENDING || m.getLeaseUntil() == null
                || !m.getLeaseUntil().isBefore(now)) return;
        boolean safe = channels.find(m.getChannel()).map(MessageChannel::resendSafeAfterInterruption).orElse(false);
        List<OutboxRecipient> all = recipients.findByMessageIdOrderByIdAsc(id);
        if (!safe) {
            all.stream().filter(OutboxRecipient::open).forEach(r -> {
                r.setStatus(RecipientStatus.UNCERTAIN);
                r.setDetail("The send attempt was interrupted; the channel may have taken the message");
                r.setUpdatedAt(now);
            });
            recipients.saveAll(all);
        }
        OutboxStatus next = safe ? OutboxStatus.PENDING : OutboxStatus.UNCERTAIN;
        finish(m, next, now, "The send attempt was interrupted (lease expired)");
        m.setNextAttemptAt(now);
        messages.save(m);
        publish(id, OutboxStatus.SENDING, next);
    }

    private static void finish(OutboxMessage m, OutboxStatus next, Instant now, String error) {
        m.setStatus(next);
        m.setLeaseOwner(null);
        m.setLeaseUntil(null);
        m.setLastError(OutboxOutcomes.clip(error));
        m.setUpdatedAt(now);
    }

    private void publish(long id, OutboxStatus from, OutboxStatus to) {
        messages.findById(id).ifPresent(m -> events.publishEvent(new OutboxStatusChanged(id, m.getChannel(),
                m.getSourceEntryUid(), m.getTenantId(), from, to)));
    }

    private Map<String, Object> payload(OutboxMessage m) {
        try {
            return m.getPayload() == null ? Map.of() : json.readValue(m.getPayload(), new TypeReference<>() {});
        } catch (Exception e) {
            return Map.of();
        }
    }
}
