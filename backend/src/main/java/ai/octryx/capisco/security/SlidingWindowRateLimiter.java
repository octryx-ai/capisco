package ai.octryx.capisco.security;

import java.time.Clock;
import java.time.Duration;
import java.util.ArrayDeque;
import java.util.Deque;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * At most {@code limit} events per key within a sliding {@code window}, kept in memory of this instance.
 * Several instances each allow the limit; that is coarse on purpose and still stops a single client hammering.
 */
public class SlidingWindowRateLimiter {

    /** Keys tracked at most; beyond that the oldest idle keys are dropped so memory stays bounded. */
    static final int MAX_KEYS = 10_000;

    private final int limit;
    private final Duration window;
    private final Clock clock;
    private final Map<String, Deque<Long>> events = new ConcurrentHashMap<>();

    public SlidingWindowRateLimiter(int limit, Duration window) {
        this(limit, window, Clock.systemUTC());
    }

    public SlidingWindowRateLimiter(int limit, Duration window, Clock clock) {
        if (limit < 1) {
            throw new IllegalArgumentException("limit must be at least 1");
        }
        this.limit = limit;
        this.window = window;
        this.clock = clock;
    }

    /** Records one event for {@code key}; false when the key already used up its limit (the event is then not counted). */
    public boolean tryAcquire(String key) {
        long now = clock.millis();
        if (events.size() > MAX_KEYS) {
            prune(now);
        }
        Deque<Long> times = events.computeIfAbsent(key == null ? "?" : key, k -> new ArrayDeque<>());
        synchronized (times) {
            drop(times, now);
            if (times.size() >= limit) {
                return false;
            }
            times.addLast(now);
            return true;
        }
    }

    /** Seconds until {@code key} may act again (at least 1). */
    public long retryAfterSeconds(String key) {
        Deque<Long> times = events.get(key == null ? "?" : key);
        if (times == null) {
            return 1;
        }
        synchronized (times) {
            Long oldest = times.peekFirst();
            if (oldest == null) {
                return 1;
            }
            long waitMs = oldest + window.toMillis() - clock.millis();
            return Math.max(1, (waitMs + 999) / 1000);
        }
    }

    private void drop(Deque<Long> times, long now) {
        long horizon = now - window.toMillis();
        while (!times.isEmpty() && times.peekFirst() <= horizon) {
            times.removeFirst();
        }
    }

    private void prune(long now) {
        events.entrySet().removeIf(e -> {
            synchronized (e.getValue()) {
                drop(e.getValue(), now);
                return e.getValue().isEmpty();
            }
        });
        if (events.size() > MAX_KEYS) {
            // Everything is live: forget all rather than grow without bound.
            events.clear();
        }
    }
}
