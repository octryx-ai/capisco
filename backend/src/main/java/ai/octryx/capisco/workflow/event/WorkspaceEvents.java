package ai.octryx.capisco.workflow.event;

import ai.octryx.capisco.workflow.extension.TriggerDelivery;
import ai.octryx.capisco.workflow.extension.TriggerDeliveryRepository;
import ai.octryx.capisco.workflow.extension.TriggerSubscription;
import ai.octryx.capisco.workflow.extension.TriggerSubscriptionRepository;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.workflow.service.WorkflowService;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Workspace events: after the change that caused them is committed, the published workflows of the event's workspace
 * that subscribed to its type run in the background, once per idempotency key. Workflows started by an event may
 * cause further events only up to a small depth, so a workflow cannot trigger itself without end.
 */
@Component
public class WorkspaceEvents {

    /** Custom event types that workflows emit: {@code event.} and a lower-case name. */
    public static final Pattern CUSTOM = Pattern.compile("event\\.[a-z0-9][a-z0-9.-]{0,60}");
    static final int MAX_DEPTH = 3;
    private static final Logger log = LoggerFactory.getLogger(WorkspaceEvents.class);
    private static final ThreadLocal<Integer> DEPTH = ThreadLocal.withInitial(() -> 0);

    /** Starts one workflow run with the event's input. */
    public interface Launcher {
        void start(Workflow workflow, Map<String, Object> input);
    }

    private final TriggerSubscriptionRepository subscriptions;
    private final TriggerDeliveryRepository deliveries;
    private final WorkflowRepository workflows;
    private final Launcher launcher;
    private final TransactionTemplate writes;
    private final ExecutorService executor;

    @Autowired
    public WorkspaceEvents(TriggerSubscriptionRepository subscriptions, TriggerDeliveryRepository deliveries,
                           WorkflowRepository workflows, @Lazy WorkflowService runs,
                           PlatformTransactionManager transactions) {
        this(subscriptions, deliveries, workflows, (w, input) -> runs.executePublished(w.getId(), input), transactions,
                Executors.newThreadPerTaskExecutor(Thread.ofVirtual().name("workspace-event-", 0).factory()));
    }

    public WorkspaceEvents(TriggerSubscriptionRepository subscriptions, TriggerDeliveryRepository deliveries,
                           WorkflowRepository workflows, Launcher launcher, PlatformTransactionManager transactions,
                           ExecutorService executor) {
        this.subscriptions = subscriptions;
        this.deliveries = deliveries;
        this.workflows = workflows;
        this.launcher = launcher;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
        this.executor = executor;
    }

    /** Publishes after the current transaction commits (at once without one); nothing happens on a rollback. */
    public void publish(String type, long workspace, Map<String, Object> payload, String key) {
        if (type == null || type.isBlank() || key == null || key.isBlank() || key.length() > 200) {
            throw new IllegalArgumentException("An event type and an idempotency key are required");
        }
        int depth = DEPTH.get();
        if (depth >= MAX_DEPTH) {
            log.warn("Event {} in workspace {} dropped: started by an event {} levels deep", type, workspace, depth);
            return;
        }
        Map<String, Object> input = ClientRunInput.withoutControlKeys(payload == null ? Map.of() : payload);
        input.remove("username");
        input.remove("userRoles");
        input.put("_trigger", type);
        input.put("_workspaceId", workspace);
        Runnable task = () -> executor.execute(() -> deliver(type, workspace, input, key, depth + 1));
        if (TransactionSynchronizationManager.isSynchronizationActive()) {
            TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
                @Override
                public void afterCommit() {
                    task.run();
                }
            });
        } else {
            task.run();
        }
    }

    /** Runs the subscribed workflows now, in this thread; returns how many started. */
    int deliver(String type, long workspace, Map<String, Object> input, String key, int depth) {
        TriggerDelivery delivery = writes.execute(s -> {
            if (deliveries.existsByTriggerTypeAndIdempotencyKey(type, key)) return null;
            TriggerDelivery row = new TriggerDelivery();
            row.setTriggerType(type);
            row.setIdempotencyKey(key);
            row.setFiredAt(Instant.now());
            return deliveries.save(row);
        });
        if (delivery == null) return 0;
        int started = 0;
        DEPTH.set(depth);
        try {
            for (TriggerSubscription sub : subscriptions.findByTriggerTypeAndEnabledTrueOrderByIdAsc(type)) {
                if (sub.getAccountId() != null) continue;
                Optional<Workflow> workflow = workflows.findById(sub.getWorkflowId());
                if (workflow.isEmpty() || !eligible(workflow.get(), workspace)) continue;
                try {
                    launcher.start(workflow.get(), new LinkedHashMap<>(input));
                    started++;
                } catch (RuntimeException e) {
                    log.error("Event {}: workflow {} failed: {}", type, sub.getWorkflowId(), e.getMessage());
                }
            }
        } finally {
            DEPTH.remove();
        }
        int count = started;
        writes.executeWithoutResult(s -> deliveries.findById(delivery.getId()).ifPresent(d -> {
            d.setStartedRuns(count);
            deliveries.save(d);
        }));
        return started;
    }

    /** An active user workflow of the event's own workspace. */
    static boolean eligible(Workflow workflow, long workspace) {
        return workflow.isActive() && workflow.getExecutionKind() == Workflow.ExecutionKind.USER
                && Objects.equals(workflow.getWorkspaceId(), workspace);
    }

    @PreDestroy
    void shutdown() {
        executor.shutdown();
    }
}
