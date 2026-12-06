package ai.octryx.capisco.workflow.extension;

import ai.octryx.capisco.messaging.inbound.InboundAccount;
import ai.octryx.capisco.messaging.inbound.InboundAccountRepository;
import ai.octryx.capisco.moduleapi.messaging.TriggerGateway;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.workflow.service.WorkflowService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Component;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Instant;
import java.util.*;

/**
 * Fires trigger types for modules: starts the published version of every subscribed workflow of the account's
 * workspace (or a Global one). An idempotency key already fired for the type starts nothing again.
 */
@Component
public class WorkflowTriggers implements TriggerGateway {

    private static final Logger log = LoggerFactory.getLogger(WorkflowTriggers.class);

    /** Starts one workflow run with the trigger's input. */
    public interface Launcher {
        void start(Workflow workflow, Map<String, Object> input);
    }

    private final TriggerSubscriptionRepository subscriptions;
    private final TriggerDeliveryRepository deliveries;
    private final InboundAccountRepository accounts;
    private final WorkflowRepository workflows;
    private final Launcher launcher;
    private final TransactionTemplate writes;

    @Autowired
    public WorkflowTriggers(TriggerSubscriptionRepository subscriptions, TriggerDeliveryRepository deliveries,
                            InboundAccountRepository accounts, WorkflowRepository workflows,
                            @Lazy WorkflowService runs, PlatformTransactionManager transactions) {
        this(subscriptions, deliveries, accounts, workflows, (w, input) -> runs.executePublished(w.getId(), input),
                transactions);
    }

    public WorkflowTriggers(TriggerSubscriptionRepository subscriptions, TriggerDeliveryRepository deliveries,
                            InboundAccountRepository accounts, WorkflowRepository workflows, Launcher launcher,
                            PlatformTransactionManager transactions) {
        this.subscriptions = subscriptions;
        this.deliveries = deliveries;
        this.accounts = accounts;
        this.workflows = workflows;
        this.launcher = launcher;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    @Override
    public int fire(String triggerType, long accountId, Map<String, Object> payload, String idempotencyKey) {
        if (triggerType == null || idempotencyKey == null || idempotencyKey.isBlank() || idempotencyKey.length() > 200) {
            throw new IllegalArgumentException("A trigger type and an idempotency key are required");
        }
        InboundAccount account = accounts.findById(accountId)
                .orElseThrow(() -> new IllegalArgumentException("Unknown account " + accountId));
        TriggerDelivery delivery = writes.execute(s -> {
            if (deliveries.existsByTriggerTypeAndIdempotencyKey(triggerType, idempotencyKey)) return null;
            TriggerDelivery row = new TriggerDelivery();
            row.setTriggerType(triggerType);
            row.setIdempotencyKey(idempotencyKey);
            row.setFiredAt(Instant.now());
            return deliveries.save(row);
        });
        if (delivery == null) return 0;
        Map<String, Object> input = ClientRunInput.withoutControlKeys(payload);
        input.put("_trigger", triggerType);
        input.put("_accountId", accountId);
        int started = 0;
        for (TriggerSubscription sub : subscriptions.findByTriggerTypeAndEnabledTrueOrderByIdAsc(triggerType)) {
            if (sub.getAccountId() != null && sub.getAccountId() != accountId) continue;
            Optional<Workflow> workflow = workflows.findById(sub.getWorkflowId());
            if (workflow.isEmpty() || !usableFor(workflow.get(), account)) continue;
            try {
                launcher.start(workflow.get(), new LinkedHashMap<>(input));
                started++;
            } catch (RuntimeException e) {
                log.error("Trigger {}: workflow {} failed to start: {}", triggerType, sub.getWorkflowId(), e.getMessage());
            }
        }
        int count = started;
        writes.executeWithoutResult(s -> deliveries.findById(delivery.getId()).ifPresent(d -> {
            d.setStartedRuns(count);
            deliveries.save(d);
        }));
        return started;
    }

    /** A workflow of the account's workspace, or a Global one. */
    static boolean usableFor(Workflow workflow, InboundAccount account) {
        return workflow.getWorkspaceId() == null || Objects.equals(workflow.getWorkspaceId(), account.getWorkspaceId());
    }
}
