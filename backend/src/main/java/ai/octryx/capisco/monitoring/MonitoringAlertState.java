package ai.octryx.capisco.monitoring;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DataIntegrityViolationException;

import java.time.Duration;
import java.time.Instant;
import java.util.*;

/**
 * Turns "these alerts fire now" into idempotent state changes: new ones notified once, gone ones resolved once, flapping reopened quietly.
 * A poll resolves only alerts of its own origin.
 */
public class MonitoringAlertState {

    private static final Logger log = LoggerFactory.getLogger(MonitoringAlertState.class);
    private static final ObjectMapper JSON = new ObjectMapper();
    /** Fires again within this time after its resolve: reopened quietly. */
    static final Duration RENOTIFY_AFTER = Duration.ofMinutes(10);
    /** last_seen_at is refreshed at most this often - a calm poll writes nothing. */
    static final Duration SEEN_EVERY = Duration.ofMinutes(5);

    public interface Store {
        Optional<MonitoringAlert> find(String fingerprint);

        List<MonitoringAlert> firing();

        /** Throws DataIntegrityViolationException when another instance recorded the same alert first. */
        MonitoringAlert save(MonitoringAlert alert);
    }

    public interface Notifier {
        void fired(FiringAlert alert);

        void resolved(MonitoringAlert alert);
    }

    public record Outcome(int fired, int resolved, int firing) {
        public boolean changed() {
            return fired > 0 || resolved > 0;
        }
    }

    private final Store store;
    private final Notifier notifier;

    public MonitoringAlertState(Store store, Notifier notifier) {
        this.store = store;
        this.notifier = notifier;
    }

    public Outcome apply(List<FiringAlert> seen, String origin, Instant now) {
        int fired = 0;
        int resolved = 0;
        var present = new HashSet<String>();
        for (FiringAlert a : seen) {
            if (a == null || !present.add(a.fingerprint())) continue;
            var known = store.find(a.fingerprint());
            if (known.isEmpty()) {
                if (record(a, now)) {
                    fired++;
                    notifyFired(a, now);
                }
                continue;
            }
            MonitoringAlert state = known.get();
            if (state.getResolvedAt() != null) {
                boolean quiet = state.getResolvedAt().isAfter(now.minus(RENOTIFY_AFTER));
                state.setResolvedAt(null);
                state.setFiringSince(now);
                state.setLastSeenAt(now);
                store.save(state);
                if (!quiet) {
                    fired++;
                    notifyFired(a, now);
                }
            } else if (state.getLastSeenAt() == null || state.getLastSeenAt().isBefore(now.minus(SEEN_EVERY))) {
                state.setLastSeenAt(now);
                store.save(state);
            }
        }
        for (MonitoringAlert state : store.firing()) {
            if (!origin.equals(state.getOrigin()) || present.contains(state.getFingerprint())) continue;
            state.setResolvedAt(now);
            store.save(state);
            resolved++;
            try {
                notifier.resolved(state);
            } catch (RuntimeException e) {
                log.warn("Resolve of alert {} not reflected in notifications: {}", state.getAlertname(), e.getMessage());
            }
        }
        return new Outcome(fired, resolved, present.size());
    }

    /** First sight: recorded before it is notified, so a second instance that loses the insert says nothing. */
    private boolean record(FiringAlert a, Instant now) {
        var state = new MonitoringAlert();
        state.setFingerprint(a.fingerprint());
        state.setOrigin(a.origin());
        state.setAlertname(a.alertname());
        state.setSeverity(a.severity());
        state.setTenantKey(a.tenantKey());
        state.setLabelsJson(json(a.labels()));
        state.setFiringSince(now);
        state.setLastSeenAt(now);
        try {
            store.save(state);
            return true;
        } catch (DataIntegrityViolationException taken) {
            return false;
        }
    }

    private void notifyFired(FiringAlert a, Instant now) {
        try {
            notifier.fired(a);
            store.find(a.fingerprint()).ifPresent(s -> {
                s.setNotifiedAt(now);
                store.save(s);
            });
        } catch (RuntimeException e) {
            // the state stays recorded: a broken recipient list must not turn into a notification every poll
            log.warn("Alert {} recorded, but not notified: {}", a.alertname(), e.getMessage());
        }
    }

    private static String json(Map<String, String> labels) {
        try {
            return JSON.writeValueAsString(new TreeMap<>(labels == null ? Map.of() : labels));
        } catch (Exception e) {
            return "{}";
        }
    }
}
