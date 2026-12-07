package ai.octryx.capisco.messaging.inbound;

import ai.octryx.capisco.environment.EnvironmentVariableService;
import ai.octryx.capisco.instance.InstanceRole;
import ai.octryx.capisco.moduleapi.inbound.ConnectionCheck;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.inbound.InboundSession;
import ai.octryx.capisco.moduleapi.inbound.PollOutcome;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Duration;
import java.time.Instant;
import java.util.*;
import java.util.concurrent.*;
import java.util.function.Consumer;

/**
 * Runs inbound adapters: per enabled account it takes a lease, opens a session, polls it at the adapter's interval
 * and records health. A failed start or poll closes the session and waits a doubling backoff before the next try.
 */
@Component
public class InboundRuntime {

    private static final Logger log = LoggerFactory.getLogger(InboundRuntime.class);

    private record Held(InboundSession session, Duration interval, Instant nextPollAt, boolean polling) {
    }

    private final InboundAccountRepository accounts;
    private final InboundAccounts administration;
    private final InboundAdapters adapters;
    private final InboundCursorRepository cursors;
    private final EnvironmentVariableService variables;
    private final TransactionTemplate writes;
    private final Map<Long, Held> held = new ConcurrentHashMap<>();
    private final String owner = "inbound-" + UUID.randomUUID();
    private final Duration lease;
    private final long backoffSeconds;
    private final long maxBackoffSeconds;
    private Executor pollers;
    private InstanceRole instance;
    private Clock clock = Clock.systemUTC();

    public InboundRuntime(InboundAccountRepository accounts, InboundAccounts administration, InboundAdapters adapters,
                          InboundCursorRepository cursors, EnvironmentVariableService variables,
                          PlatformTransactionManager transactions,
                          @Value("${app.messaging.inbound.lease-seconds:90}") long leaseSeconds,
                          @Value("${app.messaging.inbound.backoff-seconds:30}") long backoffSeconds,
                          @Value("${app.messaging.inbound.max-backoff-seconds:1800}") long maxBackoffSeconds,
                          @Value("${app.messaging.inbound.threads:4}") int threads) {
        this.accounts = accounts;
        this.administration = administration;
        this.adapters = adapters;
        this.cursors = cursors;
        this.variables = variables;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.lease = Duration.ofSeconds(Math.max(15, leaseSeconds));
        this.backoffSeconds = Math.max(1, backoffSeconds);
        this.maxBackoffSeconds = Math.max(this.backoffSeconds, maxBackoffSeconds);
        this.pollers = Executors.newFixedThreadPool(Math.max(1, threads), r -> {
            Thread t = new Thread(r, "inbound-poll");
            t.setDaemon(true);
            return t;
        });
    }

    @Autowired(required = false)
    void setInstance(InstanceRole instance) {
        this.instance = instance;
    }

    /** Tests poll on the calling thread and move the clock. */
    void useForTests(Executor pollers, Clock clock) {
        this.pollers = pollers;
        this.clock = clock;
    }

    @Scheduled(fixedDelayString = "${app.messaging.inbound.tick-ms:5000}",
            initialDelayString = "${app.messaging.inbound.initial-delay-ms:20000}")
    public void tick() {
        if (instance != null && !instance.runsJobs()) return;
        try {
            runOnce();
        } catch (RuntimeException e) {
            log.error("Inbound run failed: {}", e.getMessage(), e);
        }
    }

    /** One pass over all accounts: stop what is disabled or lost, start what is due, poll what is open. */
    public void runOnce() {
        Instant now = clock.instant();
        Map<Long, InboundAccount> enabled = new HashMap<>();
        accounts.findByEnabledTrue().forEach(a -> enabled.put(a.getId(), a));
        for (Long id : List.copyOf(held.keySet())) {
            if (!enabled.containsKey(id)) close(id);
        }
        for (InboundAccount account : enabled.values()) {
            Optional<InboundAdapter> adapter = adapters.find(account.getAdapterType());
            if (adapter.isEmpty()) {
                if (account.getHealth() != AdapterHealth.UNAVAILABLE) update(account.getId(), a -> a.setHealth(AdapterHealth.UNAVAILABLE));
                continue;
            }
            Held open = held.get(account.getId());
            if (open == null) {
                start(account, adapter.get(), now);
            } else if (!takeLease(account.getId(), now)) {
                log.warn("Inbound account {}: the lease went to another instance; closing the session", account.getId());
                closeSession(account.getId(), held.remove(account.getId()));
            } else if (!open.polling() && !now.isBefore(open.nextPollAt())) {
                held.put(account.getId(), new Held(open.session(), open.interval(), open.nextPollAt(), true));
                pollers.execute(() -> poll(account.getId()));
            }
        }
    }

    /** Closes the local session of an account at once, e.g. after it was disabled. */
    public void stop(long accountId) {
        close(accountId);
    }

    /** Runs the adapter's connection test for an account, with its settings resolved as for a poll. */
    public ConnectionCheck test(long accountId) {
        InboundAccount account = administration.get(accountId);
        InboundAdapter adapter = adapters.find(account.getAdapterType())
                .orElseThrow(() -> new IllegalArgumentException("The adapter of this account is not installed"));
        try {
            ConnectionCheck check = adapter.test(new AccountHandle(account, administration.settingsOf(account),
                    variables, cursors, writes));
            return check == null ? ConnectionCheck.unsupported() : check;
        } catch (RuntimeException e) {
            return new ConnectionCheck(false, String.valueOf(e.getMessage()), List.of());
        }
    }

    /** Whether this instance holds an open session of the account. */
    public boolean holds(long accountId) {
        return held.containsKey(accountId);
    }

    @PreDestroy
    public void shutdown() {
        List.copyOf(held.keySet()).forEach(this::close);
        if (pollers instanceof ExecutorService service) service.shutdownNow();
    }

    private void start(InboundAccount account, InboundAdapter adapter, Instant now) {
        if (account.getNextAttemptAt() != null && now.isBefore(account.getNextAttemptAt())) return;
        if (!takeLease(account.getId(), now)) return;
        try {
            AccountHandle handle = new AccountHandle(account, administration.settingsOf(account), variables, cursors,
                    writes);
            InboundSession session = adapter.open(handle);
            held.put(account.getId(), new Held(session, interval(adapter, handle), now, false));
            update(account.getId(), a -> {
                a.setHealth(AdapterHealth.RUNNING);
                a.setLastError(null);
            });
        } catch (Exception e) {
            failed(account.getId(), "Start failed: " + e.getMessage());
        }
    }

    private void poll(long accountId) {
        Held open = held.get(accountId);
        if (open == null) return;
        try {
            PollOutcome outcome = open.session().poll();
            Instant now = clock.instant();
            int received = outcome == null ? 0 : outcome.received();
            update(accountId, a -> {
                a.setHealth(AdapterHealth.RUNNING);
                a.setLastPollAt(now);
                a.setLastSuccessAt(now);
                a.setLastError(null);
                a.setConsecutiveFailures(0);
                a.setNextAttemptAt(null);
                a.setReceivedTotal(a.getReceivedTotal() + Math.max(0, received));
            });
            boolean more = outcome != null && outcome.moreWaiting();
            held.computeIfPresent(accountId, (id, h) -> new Held(h.session(), h.interval(),
                    more ? now : now.plus(h.interval()), false));
        } catch (Exception e) {
            closeSession(accountId, held.remove(accountId));
            failed(accountId, "Poll failed: " + e.getMessage());
        }
    }

    /** The adapter's interval for this account, at least one second. */
    private static Duration interval(InboundAdapter adapter, AccountHandle account) {
        Duration asked;
        try {
            asked = adapter.pollInterval(account);
        } catch (RuntimeException e) {
            asked = adapter.pollInterval();
        }
        return asked == null || asked.compareTo(Duration.ofSeconds(1)) < 0 ? Duration.ofSeconds(1) : asked;
    }

    private void failed(long accountId, String error) {
        Instant now = clock.instant();
        update(accountId, a -> {
            int failures = a.getConsecutiveFailures() + 1;
            long wait = Math.min(maxBackoffSeconds, backoffSeconds * (1L << Math.min(failures - 1, 20)));
            a.setConsecutiveFailures(failures);
            a.setHealth(AdapterHealth.BACKOFF);
            a.setLastPollAt(now);
            a.setLastError(error.length() > 1000 ? error.substring(0, 1000) : error);
            a.setNextAttemptAt(now.plusSeconds(wait));
        });
        writes.executeWithoutResult(s -> accounts.release(accountId, owner));
        log.warn("Inbound account {}: {}", accountId, error);
    }

    private void close(long accountId) {
        closeSession(accountId, held.remove(accountId));
        writes.executeWithoutResult(s -> accounts.release(accountId, owner));
    }

    private static void closeSession(long accountId, Held open) {
        if (open == null) return;
        try {
            open.session().close();
        } catch (RuntimeException e) {
            log.warn("Inbound account {}: closing the session failed: {}", accountId, e.getMessage());
        }
    }

    private boolean takeLease(long accountId, Instant now) {
        Integer taken = writes.execute(s -> accounts.lease(accountId, owner, now.plus(lease), now));
        return taken != null && taken == 1;
    }

    private void update(long accountId, Consumer<InboundAccount> change) {
        writes.executeWithoutResult(s -> accounts.findById(accountId).ifPresent(a -> {
            change.accept(a);
            a.setUpdatedAt(clock.instant());
            accounts.save(a);
        }));
    }
}
