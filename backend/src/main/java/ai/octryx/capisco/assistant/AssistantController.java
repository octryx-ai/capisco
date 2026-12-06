package ai.octryx.capisco.assistant;

import org.springframework.web.bind.annotation.*;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.http.*;
import java.util.*;

@RestController
@RequestMapping("/api/assistant")
@PreAuthorize("hasAnyRole('USER','ADMIN')")
public class AssistantController {
    private final AssistantSettings settings;
    private final AssistantAccess access;
    private final AssistantConversationStore store;
    private final AssistantRunService runs;
    private final AssistantTools tools;
    private final AssistantDataPolicy policy;
    private final AssistantPageService pages;
    private final AssistantIdentity identity;
    private final ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository datasets;
    private final AssistantReadiness readiness;

    public AssistantController(
            AssistantSettings s,
            AssistantConversationStore st,
            AssistantRunService r,
            AssistantTools t,
            AssistantDataPolicy p,
            AssistantPageService ps,
            AssistantIdentity i,
            AssistantAccess access,
            ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository datasets,
            AssistantReadiness readiness) {
        this.readiness = readiness;
        this.access = access;
        settings = s;
        store = st;
        runs = r;
        tools = t;
        policy = p;
        pages = ps;
        identity = i;
        this.datasets = datasets;
    }

    @GetMapping("/capabilities")
    public Map<String, Object> capabilities() {
        identity.authentication();
        var effective = access.effective();
        return Map.ofEntries(
                Map.entry("allowed", effective.allowed()),
                Map.entry("models", effective.models()),
                Map.entry(
                        "defaultModel",
                        effective.defaultModel() == null ? "" : effective.defaultModel()),
                Map.entry("enabled", settings.enabled()),
                Map.entry("ready", readiness.ready()),
                Map.entry("state", readiness.state().name()),
                Map.entry("dataRouteApproved", settings.dataRouteApproved()),
                Map.entry("retentionDays", settings.retentionDays()),
                Map.entry("scopeKey", identity.scope()),
                Map.entry(
                        "tools",
                        effective.allowed() && settings.enabled() && settings.dataRouteApproved()
                                ? tools.definitions()
                                : List.of()),
                Map.entry(
                        "dataPolicy",
                        effective.allowed() && settings.enabled() && settings.dataRouteApproved()
                                ? policy.rules().stream()
                                        .map(
                                                rule -> {
                                                    var dataset =
                                                            datasets.findFirstByNameOrderByIdAsc(rule.dataset());
                                                    var item = new LinkedHashMap<String, Object>();
                                                    item.put("dataset", rule.dataset());
                                                    if (dataset != null)
                                                        item.put("datasetId", dataset.getId());
                                                    item.put("keyColumns", rule.keyColumns());
                                                    item.put("fields", rule.fields());
                                                    item.put("allowedModels", rule.allowedModels());
                                                    item.put("sourceMode", rule.sourceMode());
                                                    item.put("allFields", rule.allFields());
                                                    item.put("dataAsOf", rule.dataAsOf());
                                                    return item;
                                                })
                                        .toList()
                                : List.of()),
                Map.entry(
                        "limits",
                        Map.of(
                                "promptCharacters",
                                6000,
                                "messages",
                                40,
                                "concurrentPerUser",
                                1,
                                "concurrentInstance",
                                4,
                                "toolCalls",
                                4,
                                "runSeconds",
                                settings.runTimeoutSeconds(),
                                "outputTokensPerCall",
                                2400)));
    }

    private Map<String, Object> view(AssistantConversation c, boolean history) {
        var v = new LinkedHashMap<String, Object>();
        v.put("id", c.id);
        v.put("createdAt", c.createdAt.toString());
        v.put("expiresAt", c.expiresAt.toString());
        if (history) v.put("messages", AssistantJson.plain(AssistantJson.array(c.transcript)));
        return v;
    }

    @GetMapping("/conversations")
    public List<Map<String, Object>> list() {
        return store.list().stream().map(c -> view(c, false)).toList();
    }

    @PostMapping("/conversations")
    public Map<String, Object> create() {
        return view(store.create(), true);
    }

    @GetMapping("/conversations/{id}")
    public Map<String, Object> get(@PathVariable String id) {
        return view(store.get(id), true);
    }

    @DeleteMapping("/conversations/{id}")
    public ResponseEntity<Void> delete(@PathVariable String id) {
        store.requireDeletable(id);
        runs.cancelConversation(id);
        store.delete(id);
        return ResponseEntity.noContent().build();
    }

    public record Message(String prompt, AssistantTools.Context context, String model) {}

    @PostMapping("/conversations/{id}/messages")
    public ResponseEntity<Map<String, Object>> message(
            @PathVariable String id, @RequestBody Message body) {
        return ResponseEntity.accepted()
                .body(
                        runs.start(
                                id,
                                body.prompt(),
                                body.model(),
                                body.context() == null
                                        ? new AssistantTools.Context(
                                                null, false, Map.of(), List.of())
                                        : body.context()));
    }

    @GetMapping("/runs/{id}")
    public Map<String, Object> run(@PathVariable String id) {
        return runs.get(id);
    }

    @PostMapping("/runs/{id}/cancel")
    public Map<String, Object> cancel(@PathVariable String id) {
        return runs.cancel(id);
    }

    @PostMapping("/conversations/{id}/proposals/{proposalId}/accept")
    public Map<String, Object> accept(@PathVariable String id, @PathVariable String proposalId) {
        settings.requireDataRoute();
        identity.requireAccess();
        return identity.permitted(
                null, identity.scope(), () -> store.acceptProposal(id, proposalId));
    }

    @ExceptionHandler(IllegalArgumentException.class)
    public ResponseEntity<Map<String, String>> bad(IllegalArgumentException e) {
        return ResponseEntity.badRequest()
                .body(Map.of("messageKey", AssistantRunService.safeError(e)));
    }

    @ExceptionHandler(IllegalStateException.class)
    public ResponseEntity<Map<String, String>> unavailable(IllegalStateException e) {
        return ResponseEntity.status(HttpStatus.SERVICE_UNAVAILABLE)
                .body(Map.of("messageKey", AssistantRunService.safeError(e)));
    }

    @ExceptionHandler(org.springframework.security.access.AccessDeniedException.class)
    public ResponseEntity<Map<String, String>> forbidden(
            org.springframework.security.access.AccessDeniedException e) {
        return ResponseEntity.status(HttpStatus.FORBIDDEN)
                .body(Map.of("messageKey", AssistantRunService.safeError(e)));
    }
}
