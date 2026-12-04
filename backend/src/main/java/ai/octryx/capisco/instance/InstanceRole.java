package ai.octryx.capisco.instance;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Component;

import java.lang.management.ManagementFactory;
import java.net.InetAddress;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;

/**
 * What this instance is for: BOTH (default, as before), WEB (screens only) or WORKER (scheduled work only).
 * The id survives no restart on purpose, so a restarted process does not mistake its old job claims for its own.
 */
@Component
public class InstanceRole {

    private static final Logger log = LoggerFactory.getLogger(InstanceRole.class);

    public static final String BOTH = "BOTH";
    public static final String WEB = "WEB";
    public static final String WORKER = "WORKER";

    /**
     * BOTH, WEB or WORKER. Anything else is refused at startup rather than
     * guessed at - a typo that silently means "runs no jobs" is a queue that
     * quietly stops moving.
     */
    @Value("${app.role:BOTH}")
    private String configured;

    /** What this process calls itself. A pod name, typically. */
    @Value("${app.instance-name:}")
    private String configuredName;

    private String role = BOTH;
    private final String id = UUID.randomUUID().toString();
    private final Instant since = Instant.now();
    private String name;

    @EventListener(ApplicationReadyEvent.class)
    public void announce() {
        String wanted = configured == null ? "" : configured.trim().toUpperCase(Locale.ROOT);
        if (!wanted.equals(BOTH) && !wanted.equals(WEB) && !wanted.equals(WORKER)) {
            throw new IllegalStateException("app.role is '" + configured + "'. It has to be BOTH,"
                    + " WEB or WORKER. Refusing to start rather than guessing: a typo that means"
                    + " 'runs no jobs' is a queue that quietly stops moving, and nobody finds"
                    + " out until something that should have happened did not.");
        }
        role = wanted;
        name = resolveName();
        log.info("This instance is {} ({}), id {}", role, name, id);
        if (WEB.equals(role)) {
            log.info("Scheduled work is off here. Something else has to be running as WORKER or"
                    + " BOTH, or nothing scheduled happens at all.");
        }
    }

    /**
     * Whether scheduled work belongs to this process; every {@code @Scheduled} method asks this. {@code
     * ScheduledWorkGateTest} fails when one does not, so web instances never run schedulers by accident.
     */
    public boolean runsJobs() {
        return !WEB.equals(role);
    }

    public boolean servesUi() {
        return !WORKER.equals(role);
    }

    public String role() {
        return role;
    }

    public String id() {
        return id;
    }

    public String name() {
        return name == null ? resolveName() : name;
    }

    /** A name a person can match: the configured name (the pod in Kubernetes), else host and process id. */
    private String resolveName() {
        if (configuredName != null && !configuredName.isBlank()) {
            return configuredName.trim();
        }
        String host;
        try {
            host = InetAddress.getLocalHost().getHostName();
        } catch (Exception e) {
            host = "unknown-host";
        }
        return host + ":" + ManagementFactory.getRuntimeMXBean().getName().split("@")[0];
    }

    /** What an operator sees about this process. */
    public Map<String, Object> asMap() {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", id);
        out.put("name", name());
        out.put("role", role);
        out.put("runsJobs", runsJobs());
        out.put("servesUi", servesUi());
        out.put("since", since);
        return out;
    }
}
