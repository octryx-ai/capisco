package ai.octryx.capisco.outbox;

import ai.octryx.capisco.messaging.MessageChannels;
import ai.octryx.capisco.messaging.MessagingStoreConfig;
import ai.octryx.capisco.messaging.ScriptedChannel;
import ai.octryx.capisco.moduleapi.channel.DeliveryReport;
import ai.octryx.capisco.moduleapi.channel.RecipientStatus;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Qualifier;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.test.annotation.DirtiesContext;
import org.springframework.test.context.junit.jupiter.SpringJUnitConfig;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Map;
import java.util.UUID;

import static org.junit.jupiter.api.Assertions.*;

@SpringJUnitConfig(MessagingStoreConfig.class)
@DirtiesContext(classMode = DirtiesContext.ClassMode.AFTER_CLASS)
class OutboxWorkerTest {

    @Autowired OutboxService outbox;
    @Autowired OutboxWorker worker;
    @Autowired OutboxMessageRepository messages;
    @Autowired OutboxRecipientRepository recipients;
    @Autowired MessageChannels channels;
    @Autowired OutboxSettings settings;
    @Autowired ApplicationEventPublisher events;
    @Autowired ObjectMapper json;
    @Autowired PlatformTransactionManager transactions;
    @Autowired @Qualifier("testChannel") ScriptedChannel channel;
    @Autowired @Qualifier("safeChannel") ScriptedChannel safe;

    Instant now = Instant.parse("2026-12-01T09:00:00Z");

    @BeforeEach
    void reset() {
        channel.reset();
        safe.reset();
        at(now);
        // Earlier tests may leave unfinished messages; they are cancelled so each test sees only its own.
        new TransactionTemplate(transactions).executeWithoutResult(s -> messages.findAll().stream()
                .filter(m -> !m.getStatus().finished()).forEach(m -> {
                    m.setStatus(OutboxStatus.CANCELLED);
                    messages.save(m);
                }));
    }

    void at(Instant instant) {
        outbox.useClock(Clock.fixed(instant, ZoneOffset.UTC));
        worker.useClock(Clock.fixed(instant, ZoneOffset.UTC));
    }

    long enqueue(String channelId, List<String> to) {
        return outbox.enqueue(new OutboxService.Request(1L, channelId, UUID.randomUUID().toString(),
                Map.of("subject", "Hello"), to, null, "tester"));
    }

    OutboxMessage reload(long id) {
        return messages.findById(id).orElseThrow();
    }

    /** A worker of a freshly started instance: new lease owner, same database. */
    OutboxWorker restartedWorker(Instant instant) {
        var fresh = new OutboxWorker(messages, recipients, channels, settings, events, json, transactions);
        fresh.useClock(Clock.fixed(instant, ZoneOffset.UTC));
        return fresh;
    }

    @Test
    @DisplayName("The same idempotency key on the same channel queues one message")
    void idempotentEnqueue() {
        var request = new OutboxService.Request(1L, "test", "entry-42", Map.of(), List.of("a@example.test"), null, "t");
        long first = outbox.enqueue(request);
        long again = outbox.enqueue(request);
        assertEquals(first, again);
        assertEquals(1, messages.findAll().stream().filter(m -> m.getIdempotencyKey().equals("entry-42")).count());
        assertNotEquals(first, outbox.enqueue(new OutboxService.Request(1L, "safe", "entry-42", Map.of(),
                List.of("a@example.test"), null, "t")), "the key is unique per channel");
        assertThrows(IllegalArgumentException.class, () -> outbox.enqueue(new OutboxService.Request(1L, "test",
                "x", Map.of(), List.of(), null, "t")));
    }

    @Test
    @DisplayName("A temporary failure retries with backoff, also on another instance after a restart")
    void retryAfterRestart() {
        long id = enqueue("test", List.of("a@example.test"));
        channel.failNext("connection refused");
        assertEquals(1, worker.runOnce());
        OutboxMessage waiting = reload(id);
        assertEquals(OutboxStatus.PENDING, waiting.getStatus());
        assertEquals(1, waiting.getAttempts());
        assertEquals(now.plusSeconds(30), waiting.getNextAttemptAt());
        assertEquals(0, worker.runOnce(), "not due before the backoff");

        assertEquals(1, restartedWorker(now.plusSeconds(31)).runOnce());
        OutboxMessage done = reload(id);
        assertEquals(OutboxStatus.SENT, done.getStatus());
        assertEquals(2, done.getAttempts());
        assertEquals(2, channel.sent.size());
        assertEquals(channel.sent.get(0).idempotencyKey(), channel.sent.get(1).idempotencyKey(),
                "the key stays the same over every attempt");
    }

    @Test
    @DisplayName("An uncertain report stops all resending until a person decides")
    void uncertainWaitsForDecision() {
        long id = enqueue("test", List.of("a@example.test"));
        channel.next(RecipientStatus.UNCERTAIN);
        worker.runOnce();
        assertEquals(OutboxStatus.UNCERTAIN, reload(id).getStatus());
        assertEquals(0, restartedWorker(now.plus(Duration.ofHours(2))).runOnce());
        assertEquals(1, channel.sent.size());

        outbox.decide(id, OutboxService.Decision.RESEND, "admin");
        worker.runOnce();
        assertEquals(OutboxStatus.SENT, reload(id).getStatus());

        long other = enqueue("test", List.of("b@example.test"));
        channel.next(RecipientStatus.UNCERTAIN);
        worker.runOnce();
        outbox.decide(other, OutboxService.Decision.MARK_SENT, "admin");
        assertEquals(OutboxStatus.SENT, reload(other).getStatus());
        assertThrows(IllegalStateException.class, () -> outbox.decide(other, OutboxService.Decision.RESEND, "admin"));
    }

    @Test
    @DisplayName("A send interrupted by a crash becomes uncertain; a resend-safe channel tries again")
    void interruptedSend() {
        long unsafe = enqueue("test", List.of("a@example.test"));
        long resendable = enqueue("safe", List.of("a@example.test"));
        new TransactionTemplate(transactions).executeWithoutResult(s -> {
            messages.claim(unsafe, "crashed-instance", now.plusSeconds(60), now);
            messages.claim(resendable, "crashed-instance", now.plusSeconds(60), now);
        });
        assertEquals(0, restartedWorker(now.plusSeconds(30)).runOnce(), "the lease still runs");

        restartedWorker(now.plusSeconds(61)).runOnce();
        assertEquals(OutboxStatus.UNCERTAIN, reload(unsafe).getStatus());
        assertEquals(RecipientStatus.UNCERTAIN, recipients.findByMessageIdOrderByIdAsc(unsafe).getFirst().getStatus());
        assertTrue(channel.sent.isEmpty());
        assertEquals(OutboxStatus.SENT, reload(resendable).getStatus());
        assertEquals(1, safe.sent.size());
    }

    @Test
    @DisplayName("Outcomes are kept per recipient: only deferred ones are retried, mixed results end partial")
    void perRecipient() {
        long id = enqueue("test", List.of("ok@example.test", "later@example.test", "no@example.test"));
        channel.next(m -> new DeliveryReport(List.of(
                new DeliveryReport.RecipientOutcome("OK@example.test", RecipientStatus.ACCEPTED, "250"),
                new DeliveryReport.RecipientOutcome("later@example.test", RecipientStatus.DEFERRED, "451"),
                new DeliveryReport.RecipientOutcome("no@example.test", RecipientStatus.REJECTED, "550"))));
        worker.runOnce();
        assertEquals(OutboxStatus.PENDING, reload(id).getStatus());
        restartedWorker(now.plusSeconds(31)).runOnce();
        assertEquals(List.of("later@example.test"), channel.sent.get(1).recipients());
        assertEquals(OutboxStatus.PARTIAL, reload(id).getStatus());
    }

    @Test
    @DisplayName("After the last attempt a message fails instead of retrying forever")
    void attemptsRunOut() {
        long id = enqueue("test", List.of("a@example.test"));
        Instant at = now;
        for (int i = 0; i < settings.maxAttempts(); i++) {
            channel.failNext("down");
            restartedWorker(at).runOnce();
            at = at.plus(Duration.ofHours(2));
        }
        OutboxMessage failed = reload(id);
        assertEquals(OutboxStatus.FAILED, failed.getStatus());
        assertEquals(settings.maxAttempts(), failed.getAttempts());
        assertTrue(failed.getLastError().contains("down"));
    }

    @Test
    @DisplayName("Backoff doubles per attempt and is capped")
    void backoff() {
        var s = new OutboxSettings(8, 30, 300, 60, 20);
        assertEquals(Duration.ofSeconds(30), s.backoff(1));
        assertEquals(Duration.ofSeconds(60), s.backoff(2));
        assertEquals(Duration.ofSeconds(300), s.backoff(9));
    }
}
