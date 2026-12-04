package ai.octryx.capisco.monitoring;

import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.tenant.TenantRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

import java.time.Clock;
import java.time.Instant;
import java.util.*;

/**
 * Reads firing alerts from a configured connector READ operation and keeps notifications and the admin banner in step; off unless enabled.
 * Polls adaptively on one pod (task lease), reads unrestricted, and decides per recipient in {@link AlertRecipients}.
 */
@Component
public class MonitoringAlertPoller {

    private static final Logger log = LoggerFactory.getLogger(MonitoringAlertPoller.class);
    static final String UNAVAILABLE = "CapiscoMetricsUnavailable";
    /** Most alerts read in one poll. */
    static final int MAX_ROWS = 1000;

    private final ConnectorRegistry registry;
    private final ai.octryx.capisco.instance.TaskLease lease;
    private final MonitoringAlertRepository alerts;
    private final TenantRepository tenants;
    private final AlertBanner banner;
    private final MonitoringAlertState state;
    private final boolean enabled;
    private final String target;
    private final String operation;
    private final String query;
    private final long minInterval;
    private final long maxInterval;
    private final long errorInterval;
    private final long unavailableAfter;
    private final Clock clock;

    private long nextAt;
    private long interval;
    private Long failingSince;
    private boolean unavailableRaised;
    private boolean bannerChecked;
    private boolean notConfiguredLogged;

    public MonitoringAlertPoller(ConnectorRegistry registry, ai.octryx.capisco.instance.TaskLease lease,
                                 MonitoringAlertRepository alerts, TenantRepository tenants,
                                 AlertNotifier notifier, AlertBanner banner,
                                 @Value("${app.monitoring.alerts.enabled:false}") boolean enabled,
                                 @Value("${app.monitoring.alerts.target:}") String target,
                                 @Value("${app.monitoring.alerts.operation:}") String operation,
                                 @Value("${app.monitoring.alerts.query:}") String query,
                                 @Value("${app.monitoring.alerts.min-interval-ms:30000}") long minInterval,
                                 @Value("${app.monitoring.alerts.max-interval-ms:120000}") long maxInterval,
                                 @Value("${app.monitoring.alerts.error-interval-ms:300000}") long errorInterval,
                                 @Value("${app.monitoring.alerts.unavailable-after-ms:600000}") long unavailableAfter) {
        this.registry = registry;
        this.lease = lease;
        this.alerts = alerts;
        this.tenants = tenants;
        this.banner = banner;
        this.state = new MonitoringAlertState(store(alerts), notifier);
        this.enabled = enabled;
        this.target = target == null || target.isBlank() ? null : target.trim();
        this.operation = operation == null || operation.isBlank() ? null : operation.trim();
        this.query = query == null || query.isBlank() ? null : query;
        this.minInterval = Math.max(5000, minInterval);
        this.maxInterval = Math.max(this.minInterval, maxInterval);
        this.errorInterval = Math.max(this.minInterval, errorInterval);
        this.unavailableAfter = unavailableAfter;
        this.clock = Clock.systemUTC();
        this.interval = this.minInterval;
    }

    static MonitoringAlertState.Store store(MonitoringAlertRepository repo) {
        return new MonitoringAlertState.Store() {
            @Override public Optional<MonitoringAlert> find(String fingerprint) { return repo.findByFingerprint(fingerprint); }
            @Override public List<MonitoringAlert> firing() { return repo.findByResolvedAtIsNull(); }
            @Override public MonitoringAlert save(MonitoringAlert alert) { return repo.saveAndFlush(alert); }
        };
    }

    @Scheduled(fixedDelayString = "${app.monitoring.alerts.tick-ms:10000}", initialDelayString = "${app.monitoring.alerts.initial-delay-ms:60000}")
    public void tick() {
        if (!enabled || !configured()) return;
        long now = clock.millis();
        if (now < nextAt) return; // the calm case: no store read, no database write
        boolean ran = lease.runExclusively("MonitoringAlertPoller.tick", Math.max(1, minInterval / 1000 - 5), () -> {
            try {
                poll(now);
            } catch (RuntimeException e) {
                log.warn("Monitoring alert poll failed: {}", e.getMessage());
                nextAt = now + errorInterval;
            }
        });
        if (!ran) nextAt = now + minInterval; // another pod polls, or this one runs no jobs
    }

    /** Target and operation are both named; logs once when they are not. */
    private boolean configured() {
        if (target != null && operation != null) return true;
        if (!notConfiguredLogged) {
            log.warn("Monitoring alerts are enabled, but app.monitoring.alerts.target and .operation are not both set;"
                    + " nothing is read");
            notConfiguredLogged = true;
        }
        return false;
    }

    synchronized void poll(long now) {
        List<Map<String, Object>> rows;
        try {
            rows = registry.readAsHost(target, operation, query == null ? Map.of() : Map.of("query", query), MAX_ROWS).rows();
        } catch (ConnectorException e) {
            if ("unknown".equals(e.code())) {
                log.warn("Monitoring alerts: connector operation '{}' of target '{}' is not configured", operation, target);
                nextAt = now + errorInterval;
                return;
            }
            failed(now, e);
            return;
        } catch (RuntimeException e) {
            failed(now, e);
            return;
        }
        failingSince = null;
        var seen = new ArrayList<FiringAlert>();
        for (var row : rows) {
            var a = FiringAlert.fromRow(target, row);
            if (a != null) seen.add(a);
        }
        var outcome = state.apply(seen, MonitoringAlert.ORIGIN_STORE, Instant.ofEpochMilli(now));
        boolean changed = outcome.changed();
        if (unavailableRaised) {
            changed |= state.apply(List.of(), MonitoringAlert.ORIGIN_CAPISCO, Instant.ofEpochMilli(now)).changed();
            unavailableRaised = false;
        }
        if (changed || !bannerChecked) {
            syncBanner();
            bannerChecked = true;
        }
        interval = changed || outcome.firing() > 0 ? minInterval : Math.min(maxInterval, interval * 2);
        nextAt = now + interval;
    }

    private void failed(long now, RuntimeException e) {
        if (failingSince == null) failingSince = now;
        log.warn("Monitoring alerts: the store cannot be read ({})", e.getMessage());
        if (!unavailableRaised && now - failingSince >= unavailableAfter) {
            var own = new FiringAlert(FiringAlert.fingerprint("capisco", Map.of("alertname", UNAVAILABLE, "target", target)),
                    MonitoringAlert.ORIGIN_CAPISCO, UNAVAILABLE, "warning", null, Map.of("alertname", UNAVAILABLE));
            state.apply(List.of(own), MonitoringAlert.ORIGIN_CAPISCO, Instant.ofEpochMilli(now));
            unavailableRaised = true;
            syncBanner();
        }
        nextAt = now + errorInterval;
    }

    private void syncBanner() {
        try {
            var firing = alerts.findByResolvedAtIsNull();
            var names = new HashMap<String, String>();
            var register = tenants.findAll();
            for (var a : firing) {
                if (a.getTenantKey() != null) names.put(a.getTenantKey(), AlertNotifier.tenantName(register, a.getTenantKey()));
            }
            banner.sync(firing, names);
        } catch (DataIntegrityViolationException | IllegalStateException e) {
            log.warn("Monitoring banner not updated: {}", e.getMessage());
        }
    }

    /** For tests and diagnostics: when the next read is due. */
    long nextAt() {
        return nextAt;
    }
}
