package ai.octryx.capisco.outbox;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

import java.time.Duration;

/** Limits of the outbox worker, below {@code app.outbox.}. */
@Component
public class OutboxSettings {

    private final int maxAttempts;
    private final long backoffSeconds;
    private final long maxBackoffSeconds;
    private final long leaseSeconds;
    private final int batchSize;

    public OutboxSettings(@Value("${app.outbox.max-attempts:8}") int maxAttempts,
                          @Value("${app.outbox.backoff-seconds:30}") long backoffSeconds,
                          @Value("${app.outbox.max-backoff-seconds:3600}") long maxBackoffSeconds,
                          @Value("${app.outbox.lease-seconds:120}") long leaseSeconds,
                          @Value("${app.outbox.batch-size:20}") int batchSize) {
        this.maxAttempts = Math.max(1, maxAttempts);
        this.backoffSeconds = Math.max(1, backoffSeconds);
        this.maxBackoffSeconds = Math.max(this.backoffSeconds, maxBackoffSeconds);
        this.leaseSeconds = Math.max(10, leaseSeconds);
        this.batchSize = Math.max(1, batchSize);
    }

    public int maxAttempts() { return maxAttempts; }

    public int batchSize() { return batchSize; }

    /** Doubles per attempt from the base, capped; the first retry waits the base. */
    public Duration backoff(int attempts) {
        int doublings = Math.max(0, Math.min(attempts - 1, 30));
        return Duration.ofSeconds(Math.min(maxBackoffSeconds, backoffSeconds * (1L << doublings)));
    }

    public Duration lease() {
        return Duration.ofSeconds(leaseSeconds);
    }
}
