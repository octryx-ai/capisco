package ai.octryx.capisco.querymonitor.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ConcurrentLinkedDeque;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Tracing of what a call does, in nested spans, with an id per HTTP call in the response header.
 * Off by default, since it holds data in memory only needed on suspicion.
 */
@Service
public class TraceService {

    private static final Logger logger = LoggerFactory.getLogger(TraceService.class);

    /** Kind of a span - determines the colour and says where one has to look. */
    public enum Kind { HTTP, PHASE, SQL, WORKFLOW }

    /**
     * One span.
     *
     * {@code depths} instead of a tree structure: what gets drawn is an indented
     * list anyway, and flat it can be rendered without recursion.
     */
    public static final class Span {
        public final String name;
        public final Kind kind;
        public final int depths;
        public final long offsetMs;
        public long durationMs;
        public String hint;
        final long startNanos;

        Span(String name, Kind kind, int depths, long offsetMs, long startNanos) {
            this.name = name;
            this.kind = kind;
            this.depths = depths;
            this.offsetMs = offsetMs;
            this.startNanos = startNanos;
        }
    }

    /** One complete call. */
    public static final class Trace {
        public final String id;
        public final String name;
        public final Instant start = Instant.now();
        public final List<Span> spans = new ArrayList<>();
        public String user;
        public long totalMs;
        final long startNanos = System.nanoTime();
        final Deque<Span> pending = new ArrayDeque<>();
        long lastMark = System.nanoTime();

        Trace(String id, String name) {
            this.id = id;
            this.name = name;
        }
    }

    private static final ThreadLocal<Trace> RUNNING = new ThreadLocal<>();

    private final Deque<Trace> latest = new ConcurrentLinkedDeque<>();
    private final AtomicBoolean enabled = new AtomicBoolean(false);
    private final AtomicLong counter = new AtomicLong();

    @Value("${app.trace.enabled:false}")
    public void setInitialState(boolean value) {
        enabled.set(value);
    }

    @Value("${app.trace.keep:100}")
    private int keep;

    /**
     * Keep only calls from this duration upwards.
     *
     * Without it a page with forty small calls drowns the one that took two
     * seconds - and that is exactly the one being looked for.
     */
    @Value("${app.trace.min-ms:0}")
    private long minimumMs;

    public boolean isOn() {
        return enabled.get();
    }

    public void toggle(boolean on) {
        enabled.set(on);
        logger.info("Tracing {}", on ? "enabled" : "disabled");
        if (!on) {
            RUNNING.remove();
        }
    }

    /** Open the root (filter). Returns the id, or null when off. */
    public String begin(String name, String user) {
        if (!enabled.get()) return null;
        String id = Long.toHexString(System.nanoTime()) + "-" + counter.incrementAndGet();
        Trace v = new Trace(id, name);
        v.user = user;
        RUNNING.set(v);
        open(name, Kind.HTTP);
        return id;
    }

    /** Open a nested span. Has to end with {@link #close}. */
    public void open(String name, Kind kind) {
        Trace v = RUNNING.get();
        if (v == null) return;
        long now = System.nanoTime();
        Span s = new Span(name, kind, v.pending.size(), (now - v.startNanos) / 1_000_000, now);
        v.spans.add(s);
        v.pending.push(s);
        v.lastMark = now;
    }

    public void close(String hint) {
        Trace v = RUNNING.get();
        if (v == null || v.pending.isEmpty()) return;
        Span s = v.pending.pop();
        s.durationMs = (System.nanoTime() - s.startNanos) / 1_000_000;
        if (hint != null) s.hint = hint;
        v.lastMark = System.nanoTime();
    }

    /** A span that is already over, measured since the last mark; for places where a try block gets in the way. */
    public void point(String name) {
        Trace v = RUNNING.get();
        if (v == null) return;
        long now = System.nanoTime();
        Span s = new Span(name, Kind.PHASE, v.pending.size(),
                (v.lastMark - v.startNanos) / 1_000_000, v.lastMark);
        s.durationMs = (now - v.lastMark) / 1_000_000;
        v.spans.add(s);
        v.lastMark = now;
    }

    /** Close the root and keep it (filter). */
    public void finish(String hint) {
        Trace v = RUNNING.get();
        if (v == null) return;
        while (!v.pending.isEmpty()) {
            close(null);
        }
        RUNNING.remove();
        v.totalMs = (System.nanoTime() - v.startNanos) / 1_000_000;
        if (!v.spans.isEmpty() && hint != null) {
            v.spans.get(0).hint = hint;
        }
        if (v.totalMs < minimumMs) {
            return;
        }
        latest.addFirst(v);
        while (latest.size() > keep) {
            latest.pollLast();
        }
    }

    /** Id of the running call - for the response header. */
    public String currentIdentifier() {
        Trace v = RUNNING.get();
        return v != null ? v.id : null;
    }

    public List<Trace> traces() {
        return new ArrayList<>(latest);
    }

    public void clear() {
        latest.clear();
    }

    public long getMinimumMs() {
        return minimumMs;
    }

    public void setMinimumMs(long ms) {
        this.minimumMs = Math.max(0, ms);
    }
}
