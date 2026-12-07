package ai.octryx.capisco.messaging;

import ai.octryx.capisco.workflow.extension.TriggerSubscriptionRepository;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.workflow.service.WorkflowService;
import jakarta.annotation.PreDestroy;
import org.springframework.context.annotation.Lazy;
import org.springframework.security.concurrent.DelegatingSecurityContextCallable;
import org.springframework.stereotype.Component;

import java.time.Duration;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.concurrent.*;

@Component
public class WorkspaceWorkflowHooks {

    private final TriggerSubscriptionRepository subscriptions;
    private final WorkflowRepository workflows;
    private final WorkflowService runs;
    private final ThreadLocal<Boolean> running = new ThreadLocal<>();
    private final ExecutorService executor = new ThreadPoolExecutor(0, 8, 30, TimeUnit.SECONDS,
            new SynchronousQueue<>(), Thread.ofVirtual().name("workspace-workflow-hook-", 0).factory());

    public WorkspaceWorkflowHooks(TriggerSubscriptionRepository subscriptions, WorkflowRepository workflows,
                                  @Lazy WorkflowService runs) {
        this.subscriptions = subscriptions;
        this.workflows = workflows;
        this.runs = runs;
    }

    boolean inside() {
        return Boolean.TRUE.equals(running.get());
    }

    static boolean eligible(Workflow workflow) {
        return workflow.getWorkspaceId() != null && workflow.getExecutionKind() == Workflow.ExecutionKind.USER;
    }

    List<Map<String, Object>> run(String type, long workspace, Map<String, Object> payload, Duration timeout) {
        if (inside()) throw new IllegalStateException("Workspace hooks cannot invoke hooks recursively");
        var input = ClientRunInput.withoutControlKeys(payload);
        input.remove("username");
        input.remove("userRoles");
        input.put("_trigger", type);
        Future<List<Map<String, Object>>> future = executor.submit(new DelegatingSecurityContextCallable<>(
                () -> execute(type, workspace, input)));
        try {
            return future.get(timeout.toNanos(), TimeUnit.NANOSECONDS);
        } catch (TimeoutException e) {
            future.cancel(true);
            throw new IllegalStateException("Workspace hook timed out", e);
        } catch (InterruptedException e) {
            future.cancel(true);
            Thread.currentThread().interrupt();
            throw new IllegalStateException("Workspace hook interrupted", e);
        } catch (ExecutionException e) {
            throw new IllegalStateException("Workspace hook failed", e.getCause());
        }
    }

    private List<Map<String, Object>> execute(String type, long workspace, Map<String, Object> input) {
        running.set(true);
        try {
            List<Map<String, Object>> results = new ArrayList<>();
            for (var sub : subscriptions.findByTriggerTypeAndEnabledTrueOrderByIdAsc(type)) {
                if (Thread.currentThread().isInterrupted()) throw new CancellationException();
                if (sub.getAccountId() != null) continue;
                var workflow = workflows.findById(sub.getWorkflowId()).orElse(null);
                if (workflow == null || !workflow.isActive() || !eligible(workflow)
                        || !Objects.equals(workflow.getWorkspaceId(), workspace)) continue;
                var result = runs.executePublished(workflow.getId(), new LinkedHashMap<>(input));
                if (!Boolean.TRUE.equals(result.get("success")) || !"completed".equals(result.get("status"))) {
                    throw new IllegalStateException("Workflow " + workflow.getId() + " did not complete");
                }
                results.add(result);
            }
            return List.copyOf(results);
        } finally {
            running.remove();
        }
    }

    @PreDestroy
    void shutdown() {
        executor.shutdownNow();
    }
}
