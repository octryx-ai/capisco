package ai.octryx.capisco.connector;

import java.time.Duration;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.function.LongSupplier;

/**
 * Which connector READs reach the audit trail ({@code app.connectors.read-audit}): {@code off}, {@code all}, or
 * {@code sampled} - the first call per operation, user and outcome in each interval, with the calls it stands for.
 */
public final class ConnectorReadAudit {

    public enum Mode { OFF, SAMPLED, ALL }

    private record Window(long start, long calls) {}

    private final Mode mode;
    private final long intervalMs;
    private final LongSupplier clock;
    private final Map<String, Window> windows = new ConcurrentHashMap<>();

    public ConnectorReadAudit(Mode mode, Duration interval, LongSupplier clock) {
        this.mode = mode;
        this.intervalMs = Math.max(1000, interval.toMillis());
        this.clock = clock;
    }

    /** From the configuration text; an unknown value samples. */
    public static ConnectorReadAudit of(String mode, long intervalSeconds) {
        Mode parsed;
        try {
            parsed = Mode.valueOf(mode == null ? "SAMPLED" : mode.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException unknown) {
            parsed = Mode.SAMPLED;
        }
        return new ConnectorReadAudit(parsed, Duration.ofSeconds(Math.max(1, intervalSeconds)), System::currentTimeMillis);
    }

    public static ConnectorReadAudit off() {
        return new ConnectorReadAudit(Mode.OFF, Duration.ofMinutes(5), System::currentTimeMillis);
    }

    /**
     * Counts one READ; returns how many calls the entry to write stands for, or 0 when none is written now. A
     * sampled entry covers the calls since the previous entry of the same operation, user and outcome.
     */
    public long admit(String operationId, String user, boolean failed) {
        if (mode == Mode.OFF) return 0;
        if (mode == Mode.ALL) return 1;
        String key = operationId + "|" + user + "|" + failed;
        long now = clock.getAsLong();
        long[] written = {0};
        windows.compute(key, (k, w) -> {
            if (w == null || now - w.start() >= intervalMs) {
                written[0] = w == null ? 1 : w.calls() + 1;
                return new Window(now, 0);
            }
            return new Window(w.start(), w.calls() + 1);
        });
        if (windows.size() > 10_000) windows.entrySet().removeIf(e -> now - e.getValue().start() >= intervalMs);
        return written[0];
    }
}
