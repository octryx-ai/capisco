package ai.octryx.capisco.messaging;

import ai.octryx.capisco.i18n.LabelTexts;
import ai.octryx.capisco.messaging.inbound.*;
import ai.octryx.capisco.moduleapi.inbound.InboundAdapter;
import ai.octryx.capisco.moduleapi.workflow.WorkflowTriggerType;
import ai.octryx.capisco.workflow.event.WorkspaceEvents;
import ai.octryx.capisco.workflow.extension.TriggerSubscription;
import ai.octryx.capisco.workflow.extension.TriggerSubscriptionRepository;
import ai.octryx.capisco.workflow.extension.WorkflowExtensions;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.security.core.Authentication;
import org.springframework.web.bind.annotation.*;

import java.time.Instant;
import java.util.*;

/**
 * Administration of what messaging modules contribute: adapter types and their account forms, accounts with health,
 * channels, and which workflows a trigger type starts. Stored secrets are variable references; values never leave.
 */
@RestController
@RequestMapping("/api/messaging")
@PreAuthorize("hasRole('ADMIN')")
public class MessagingAdminController {

    public record SubscriptionRequest(String triggerType, Long workflowId, Long accountId) {
    }

    private final InboundAdapters adapters;
    private final InboundAccounts accounts;
    private final InboundRuntime runtime;
    private final MessageChannels channels;
    private final WorkflowExtensions extensions;
    private final TriggerSubscriptionRepository subscriptions;
    private final WorkflowRepository workflows;
    private final LabelTexts texts;

    public MessagingAdminController(InboundAdapters adapters, InboundAccounts accounts, InboundRuntime runtime,
                                    MessageChannels channels, WorkflowExtensions extensions,
                                    TriggerSubscriptionRepository subscriptions, WorkflowRepository workflows,
                                    LabelTexts texts) {
        this.adapters = adapters;
        this.accounts = accounts;
        this.runtime = runtime;
        this.channels = channels;
        this.extensions = extensions;
        this.subscriptions = subscriptions;
        this.workflows = workflows;
        this.texts = texts;
    }

    @GetMapping("/adapters")
    public List<Map<String, Object>> adapters() {
        return adapters.all().values().stream().map(a -> Map.<String, Object>of("type", a.type(),
                "label", texts.resolve(a.label()), "pollSeconds", a.pollInterval().toSeconds(),
                "settings", SettingFieldViews.of(a.settings(), texts))).toList();
    }

    @GetMapping("/channels")
    public List<Map<String, Object>> channels() {
        return channels.all().values().stream().map(c -> Map.<String, Object>of("id", c.id(),
                "label", texts.resolve(c.label()), "resendSafe", c.resendSafeAfterInterruption())).toList();
    }

    @GetMapping("/accounts")
    public List<Map<String, Object>> accounts() {
        return accounts.list().stream().map(this::view).toList();
    }

    @PostMapping("/accounts")
    public ResponseEntity<Map<String, Object>> create(@RequestBody InboundAccounts.AccountRequest request,
                                                      Authentication auth) {
        return ResponseEntity.status(HttpStatus.CREATED).body(view(accounts.create(request, auth.getName())));
    }

    @PutMapping("/accounts/{id}")
    public Map<String, Object> update(@PathVariable long id, @RequestBody InboundAccounts.AccountRequest request) {
        runtime.stop(id);
        return view(accounts.update(id, request));
    }

    @PostMapping("/accounts/{id}/start")
    public Map<String, Object> start(@PathVariable long id) {
        return view(accounts.setEnabled(id, true));
    }

    @PostMapping("/accounts/{id}/stop")
    public Map<String, Object> stop(@PathVariable long id) {
        InboundAccount account = accounts.setEnabled(id, false);
        runtime.stop(id);
        return view(account);
    }

    @PostMapping("/accounts/{id}/test")
    public Map<String, Object> test(@PathVariable long id) {
        var check = runtime.test(id);
        return Map.of("ok", check.ok(), "message", String.valueOf(check.message()), "details", check.details());
    }

    @DeleteMapping("/accounts/{id}")
    public ResponseEntity<Void> delete(@PathVariable long id) {
        runtime.stop(id);
        accounts.delete(id);
        return ResponseEntity.noContent().build();
    }

    @GetMapping("/trigger-types")
    public List<Map<String, Object>> triggerTypes() {
        return extensions.triggerTypes().values().stream().map(t -> Map.<String, Object>of("id", t.id(),
                "label", texts.resolve(t.label()), "description", texts.resolve(t.description()),
                "payloadFields", t.payloadFields(), "workspaceHook", t.workspaceHook(),
                "workspaceEvent", t.workspaceEvent())).toList();
    }

    @GetMapping("/subscriptions")
    public List<Map<String, Object>> subscriptions() {
        return subscriptions.findAllByOrderByIdAsc().stream().map(this::view).toList();
    }

    @PostMapping("/subscriptions")
    public ResponseEntity<Map<String, Object>> subscribe(@RequestBody SubscriptionRequest request, Authentication auth) {
        var type = request.triggerType() == null ? null : extensions.triggerTypes().get(request.triggerType());
        if (type == null && request.triggerType() != null
                && WorkspaceEvents.CUSTOM.matcher(request.triggerType()).matches()) {
            type = WorkflowTriggerType.workspaceEvent(request.triggerType(), request.triggerType(), null, List.of());
        }
        if (type == null) {
            throw new IllegalArgumentException("Unknown trigger type");
        }
        if (request.workflowId() == null) throw new IllegalArgumentException("Unknown workflow");
        var workflow = workflows.findById(request.workflowId())
                .orElseThrow(() -> new IllegalArgumentException("Unknown workflow"));
        if (type.workspaceHook() && (request.accountId() != null || !WorkspaceWorkflowHooks.eligible(workflow))) {
            throw new IllegalArgumentException("This hook requires a workspace user workflow without an inbound account");
        }
        if (type.workspaceEvent() && (request.accountId() != null || !WorkspaceWorkflowHooks.eligible(workflow))) {
            throw new IllegalArgumentException("Workspace events start workspace user workflows, without an inbound account");
        }
        TriggerSubscription sub = new TriggerSubscription();
        sub.setTriggerType(request.triggerType());
        sub.setWorkflowId(request.workflowId());
        sub.setAccountId(request.accountId());
        sub.setCreatedBy(auth.getName());
        sub.setCreatedAt(Instant.now());
        return ResponseEntity.status(HttpStatus.CREATED).body(view(subscriptions.save(sub)));
    }

    @DeleteMapping("/subscriptions/{id}")
    public ResponseEntity<Void> unsubscribe(@PathVariable long id) {
        subscriptions.deleteById(id);
        return ResponseEntity.noContent().build();
    }

    @ExceptionHandler({IllegalArgumentException.class, NoSuchElementException.class})
    public ResponseEntity<Map<String, String>> refused(RuntimeException e) {
        HttpStatus status = e instanceof NoSuchElementException ? HttpStatus.NOT_FOUND : HttpStatus.BAD_REQUEST;
        return ResponseEntity.status(status).body(Map.of("error", String.valueOf(e.getMessage())));
    }

    private Map<String, Object> view(InboundAccount a) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", a.getId());
        out.put("adapterType", a.getAdapterType());
        out.put("adapterLabel", adapters.find(a.getAdapterType()).map(InboundAdapter::label).map(texts::resolve)
                .orElse(null));
        out.put("name", a.getName());
        out.put("tenantId", a.getTenantId());
        out.put("workspaceId", a.getWorkspaceId());
        out.put("enabled", a.isEnabled());
        out.put("settings", accounts.settingsOf(a));
        out.put("health", a.getHealth().name());
        out.put("heldHere", runtime.holds(a.getId()));
        out.put("leaseUntil", text(a.getLeaseUntil()));
        out.put("nextAttemptAt", text(a.getNextAttemptAt()));
        out.put("consecutiveFailures", a.getConsecutiveFailures());
        out.put("lastPollAt", text(a.getLastPollAt()));
        out.put("lastSuccessAt", text(a.getLastSuccessAt()));
        out.put("lastError", a.getLastError());
        out.put("receivedTotal", a.getReceivedTotal());
        return out;
    }

    private Map<String, Object> view(TriggerSubscription s) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("id", s.getId());
        out.put("triggerType", s.getTriggerType());
        out.put("workflowId", s.getWorkflowId());
        out.put("workflowName", workflows.findById(s.getWorkflowId()).map(w -> w.getName()).orElse(null));
        out.put("accountId", s.getAccountId());
        out.put("enabled", s.isEnabled());
        return out;
    }

    private static String text(Instant at) {
        return at == null ? null : at.toString();
    }
}
