package ai.octryx.capisco.staging.service;

import ai.octryx.capisco.conversation.snippet.ConversationSnippets;
import ai.octryx.capisco.servicetarget.PolicyDefinition;
import ai.octryx.capisco.servicetarget.ServiceTargetPolicies;
import ai.octryx.capisco.workflow.extension.TriggerSubscription;
import ai.octryx.capisco.workflow.extension.TriggerSubscriptionRepository;
import com.fasterxml.jackson.databind.JsonNode;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.*;

import static ai.octryx.capisco.staging.service.ExportKinds.MAPPER;
import static ai.octryx.capisco.staging.service.ExportKinds.fileName;

/**
 * What a workspace's team works with besides pages and workflows: its service target policies (current version), its
 * team snippets (never personal ones) and the subscriptions of its workflows to workspace events (not those bound to
 * a module account). Each file names its owning workspace, so a workspace export takes them along.
 */
@Service
public class StagingTeamwork {

    static final String POLICIES = "service-targets";
    static final String SNIPPETS = "snippets";
    static final String TRIGGERS = "event-triggers";
    static final List<String> FOLDERS = List.of(POLICIES, SNIPPETS, TRIGGERS);
    private static final Logger logger = LoggerFactory.getLogger(StagingTeamwork.class);

    private final JdbcTemplate jdbc;
    private final ServiceTargetPolicies policies;
    private final ConversationSnippets snippets;
    private final TriggerSubscriptionRepository subscriptions;

    public StagingTeamwork(JdbcTemplate jdbc, ServiceTargetPolicies policies, ConversationSnippets snippets,
                           TriggerSubscriptionRepository subscriptions) {
        this.jdbc = jdbc;
        this.policies = policies;
        this.snippets = snippets;
        this.subscriptions = subscriptions;
    }

    void collect(Map<String, String> files, Set<String> failed) {
        part(POLICIES, failed, () -> jdbc.queryForList("SELECT p.name, p.active, p.definition, w.workspace_key "
                + "FROM service_target_policy p JOIN workspaces w ON w.id = p.workspace_id ORDER BY w.workspace_key, p.name")
                .forEach(r -> put(files, POLICIES, r.get("workspace_key") + "__" + r.get("name"), Map.of(
                        "workspace", r.get("workspace_key"), WorkspaceImportPlanner.OWNER_FIELD, r.get("workspace_key"),
                        "name", r.get("name"), "active", r.get("active"), "definition", tree(r.get("definition"))))));
        part(SNIPPETS, failed, () -> jdbc.queryForList("SELECT s.name, s.language, s.body, s.prompts, w.workspace_key "
                + "FROM conversation_snippet s JOIN workspaces w ON w.id = s.workspace_id WHERE s.owner IS NULL "
                + "ORDER BY w.workspace_key, s.name").forEach(r -> {
            Map<String, Object> o = new TreeMap<>();
            o.put("workspace", r.get("workspace_key"));
            o.put(WorkspaceImportPlanner.OWNER_FIELD, r.get("workspace_key"));
            o.put("name", r.get("name"));
            o.put("language", r.get("language"));
            o.put("body", r.get("body"));
            o.put("prompts", prompts(r.get("prompts")));
            put(files, SNIPPETS, r.get("workspace_key") + "__" + r.get("name"), o);
        }));
        part(TRIGGERS, failed, () -> jdbc.queryForList("SELECT s.trigger_type, s.enabled, f.uuid, f.name, w.workspace_key "
                + "FROM workflow_trigger_subscription s JOIN workflows f ON f.id = s.workflow_id "
                + "JOIN workspaces w ON w.id = f.workspace_id WHERE s.account_id IS NULL ORDER BY s.id")
                .forEach(r -> put(files, TRIGGERS, r.get("workspace_key") + "__" + r.get("trigger_type") + "__" + r.get("uuid"),
                        Map.of("workspace", r.get("workspace_key"), WorkspaceImportPlanner.OWNER_FIELD, r.get("workspace_key"),
                                "triggerType", r.get("trigger_type"), "enabled", r.get("enabled"),
                                "workflowUuid", r.get("uuid"), "workflowName", r.get("name")))));
    }

    /** {@code targetWorkspace} is the workspace of a workspace import; null takes the file's own workspace. */
    String apply(String folder, JsonNode content, List<String> hints, Long targetWorkspace, String user) {
        String label = folder + "/" + content.path("name").asText(content.path("triggerType").asText("?"));
        Long workspace = targetWorkspace != null && targetWorkspace > 0 ? targetWorkspace : workspaceId(content);
        if (workspace == null) {
            hints.add(label + ": workspace '" + content.path("workspace").asText() + "' is not here");
            return "skipped";
        }
        try {
            return switch (folder) {
                case POLICIES -> policy(workspace, content);
                case SNIPPETS -> snippets.importTeam(workspace, draft(content), user == null ? "staging" : user);
                default -> trigger(content, hints, label, user);
            };
        } catch (RuntimeException refused) {
            hints.add(label + ": " + refused.getMessage());
            return "skipped";
        }
    }

    StagingImportService.Difference compare(String folder, JsonNode content) {
        String name = folder.equals(TRIGGERS) ? content.path("triggerType").asText() + " -> " + content.path("workflowName").asText()
                : content.path("name").asText();
        Long workspace = workspaceId(content);
        String verdict = workspace == null ? "new" : switch (folder) {
            case POLICIES -> jdbc.queryForList("SELECT definition, active FROM service_target_policy WHERE workspace_id = ? AND name = ?",
                    workspace, name).stream().findFirst().map(r -> same(tree(r.get("definition")), content.path("definition"))
                    && Boolean.TRUE.equals(r.get("active")) == content.path("active").asBoolean(true) ? "unchanged" : "changed").orElse("new");
            case SNIPPETS -> jdbc.queryForList("SELECT body FROM conversation_snippet WHERE workspace_id = ? AND owner IS NULL AND name = ?",
                    workspace, name).stream().findFirst().map(r -> Objects.equals(r.get("body"), content.path("body").asText())
                    ? "unchanged" : "changed").orElse("new");
            default -> jdbc.queryForObject("SELECT count(*) FROM workflow_trigger_subscription s JOIN workflows f ON f.id = s.workflow_id "
                    + "WHERE s.trigger_type = ? AND f.uuid = ? AND s.account_id IS NULL", Integer.class,
                    content.path("triggerType").asText(), content.path("workflowUuid").asText()) > 0 ? "unchanged" : "new";
        };
        return new StagingImportService.Difference(folder, name, name, verdict, List.of(), verdict.equals("new") ? "willCreate" : "");
    }

    private String policy(long workspace, JsonNode content) throws RuntimeException {
        String name = content.path("name").asText();
        PolicyDefinition definition = MAPPER.convertValue(content.path("definition"), PolicyDefinition.class);
        var before = jdbc.queryForList("SELECT version, active FROM service_target_policy WHERE workspace_id = ? AND name = ?",
                workspace, name);
        if (!content.path("active").asBoolean(true)) {
            if (before.isEmpty() || !Boolean.TRUE.equals(before.get(0).get("active"))) return "unchanged";
            policies.retire(workspace, name);
            return "changed";
        }
        int version = policies.save(workspace, name, definition, "staging import").version();
        if (before.isEmpty()) return "created";
        return ((Number) before.get(0).get("version")).intValue() == version && Boolean.TRUE.equals(before.get(0).get("active"))
                ? "unchanged" : "changed";
    }

    private String trigger(JsonNode content, List<String> hints, String label, String user) {
        List<Long> workflow = jdbc.queryForList("SELECT id FROM workflows WHERE uuid = ?", Long.class,
                content.path("workflowUuid").asText());
        if (workflow.isEmpty()) {
            hints.add(label + ": workflow '" + content.path("workflowName").asText() + "' is not here");
            return "skipped";
        }
        String type = content.path("triggerType").asText();
        boolean present = subscriptions.findAllByOrderByIdAsc().stream().anyMatch(s -> s.getWorkflowId().equals(workflow.get(0))
                && s.getTriggerType().equals(type) && s.getAccountId() == null);
        if (present) return "unchanged";
        TriggerSubscription s = new TriggerSubscription();
        s.setTriggerType(type);
        s.setWorkflowId(workflow.get(0));
        s.setEnabled(content.path("enabled").asBoolean(true));
        s.setCreatedBy(user == null ? "staging" : user);
        s.setCreatedAt(Instant.now());
        subscriptions.save(s);
        return "created";
    }

    private Long workspaceId(JsonNode content) {
        List<Long> found = jdbc.queryForList("SELECT id FROM workspaces WHERE workspace_key = ?", Long.class,
                content.path("workspace").asText(""));
        return found.isEmpty() ? null : found.get(0);
    }

    private static ConversationSnippets.Draft draft(JsonNode content) {
        List<String> prompts = new ArrayList<>();
        content.path("prompts").forEach(p -> prompts.add(p.asText()));
        String language = content.path("language").isNull() ? null : content.path("language").asText(null);
        return new ConversationSnippets.Draft(content.path("name").asText(), language, content.path("body").asText(), prompts, false);
    }

    private static List<String> prompts(Object text) {
        if (text == null || String.valueOf(text).isBlank()) return List.of();
        return Arrays.stream(String.valueOf(text).split(",")).map(String::strip).filter(p -> !p.isEmpty()).toList();
    }

    private static JsonNode tree(Object text) {
        try {
            return MAPPER.readTree(String.valueOf(text));
        } catch (Exception e) {
            throw new IllegalStateException("Unreadable policy definition", e);
        }
    }

    private static boolean same(JsonNode a, JsonNode b) {
        return MAPPER.convertValue(a, PolicyDefinition.class).equals(MAPPER.convertValue(b, PolicyDefinition.class));
    }

    private static void put(Map<String, String> files, String folder, String id, Map<String, Object> object) {
        try {
            files.put(folder + "/" + fileName(id) + ".json", MAPPER.writeValueAsString(new TreeMap<>(object)));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static void part(String folder, Set<String> failed, Runnable work) {
        try {
            work.run();
        } catch (RuntimeException e) {
            failed.add(folder);
            logger.warn("{} not exported: {}", folder, e.getMessage());
        }
    }
}
