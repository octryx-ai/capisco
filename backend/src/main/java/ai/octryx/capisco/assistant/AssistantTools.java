package ai.octryx.capisco.assistant;

import com.fasterxml.jackson.databind.JsonNode;
import ai.octryx.capisco.datamanagement.dataset.repository.DatasetRepository;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetQueryService;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.security.access.AccessDeniedException;
import java.time.Instant;
import java.util.*;

/** Register additional tools by implementing Tool: authorization always runs on the server. */
@Component
public class AssistantTools {
    public record Context(
            Long pageId, boolean draft, Map<String, String> filters, List<Selection> selections) {
        public Context {
            filters = filters == null ? Map.of() : Map.copyOf(filters);
            selections = selections == null ? List.of() : List.copyOf(selections);
            if (filters.size() > 20
                    || selections.size() > 3
                    || filters.entrySet().stream()
                            .anyMatch(e -> e.getKey().length() > 80 || e.getValue().length() > 200))
                throw new IllegalArgumentException("assistant.contextLimit");
        }
    }

    public record Selection(String dataset, Map<String, Object> keys, String componentId) {
        public Selection(String dataset, Map<String, Object> keys) {
            this(dataset, keys, null);
        }
    }

    public record Execution(
            Context context,
            String scope,
            List<Map<String, Object>> proposals,
            List<Map<String, Object>> sources,
            List<Map<String, Object>> sqlSuggestions,
            String model) {
        public Execution(
                Context context,
                String scope,
                List<Map<String, Object>> proposals,
                List<Map<String, Object>> sources,
                List<Map<String, Object>> sqlSuggestions) {
            this(context, scope, proposals, sources, sqlSuggestions, "default");
        }
    }

    public interface Tool {
        String name();

        String description();

        String parameters();

        boolean available();

        Object execute(JsonNode arguments, Execution execution);
    }

    private final Map<String, Tool> registry = new LinkedHashMap<>();
    private final AssistantIdentity identity;
    private final AssistantSettings settings;
    private final AssistantPageService pages;
    private final AssistantDataPolicy policy;
    private AssistantDataAuthorization dataAuthorization;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setDataAuthorization(AssistantDataAuthorization value) {
        dataAuthorization = value;
    }

    private ai.octryx.capisco.privacy.PersonalDataMasking masking;

    @org.springframework.beans.factory.annotation.Autowired(required = false)
    public void setMasking(ai.octryx.capisco.privacy.PersonalDataMasking value) {
        masking = value;
    }

    private final AssistantRecordReader records;
    private final AssistantSqlTools sqlTools;

    public AssistantTools(
            AssistantIdentity i,
            AssistantSettings s,
            AssistantPageService p,
            AssistantDataPolicy policy,
            DatasetRepository d,
            DatasetQueryService q,
            DataSourceRepository ds,
            ai.octryx.capisco.datamanagement.workbench.WorkbenchService workbench,
            List<Tool> extensions) {
        identity = i;
        settings = s;
        pages = p;
        this.policy = policy;
        records = new AssistantRecordReader(policy, p, d, q, () -> dataAuthorization, () -> masking);
        sqlTools = new AssistantSqlTools(i, q, ds, workbench);
        register(
                tool(
                        "explain_page",
                        "Read the authorized current page definition. Filters are context only, not"
                            + " a claim about queried data.",
                        "{}",
                        false,
                        (a, e) -> explain(e)));
        register(
                tool(
                        "read_selection",
                        "Read one explicitly selected record through its authorized page table and"
                            + " approved keys. Return its approved fields, or the complete selected"
                            + " row when explicitly configured. Never all transactions.",
                        "{\"index\":{\"type\":\"integer\",\"minimum\":0,\"maximum\":2}}",
                        false,
                        (a, e) -> records.read(a, e, page(e))));
        register(
                tool(
                        "propose_page",
                        "Propose presentation edits or add text/stat/bignumber/aggrid widgets to an"
                            + " existing container. For add use op=add, componentId, containerId,"
                            + " type, label, content (text) or queryName/valueField (KPI). Existing"
                            + " named page query references only; no new SQL/actions. Nothing is"
                            + " saved.",
                        """
                        {"changes": {"type": "array", "maxItems": 20, "items": {"type": "object",
                          "properties": {
                            "op": {"enum": ["edit", "add"]},
                            "containerId": {"type": "string"},
                            "type": {"enum": ["text", "stat", "bignumber", "aggrid"]},
                            "label": {"type": "string"}, "content": {"type": "string"},
                            "queryName": {"type": "string"}, "valueField": {"type": "string"},
                            "componentId": {"type": "string"},
                            "area": {"enum": ["content", "styles", "properties"]},
                            "key": {"type": "string"}, "value": {"type": "string"}},
                          "required": ["componentId"]}}}
                        """,
                        false,
                        (a, e) -> propose(a, e)));
        register(
                tool(
                        "propose_sql",
                        "ADMIN only: validate a SELECT suggestion for a registered SQL data source."
                            + " No execution, explain, index or schema change.",
                        "{\"dataSourceId\":{\"type\":\"integer\"},\"sql\":{\"type\":\"string\"}}",
                        true,
                        (a, e) -> sqlTools.suggest(a, e)));
        register(
                tool(
                        "sql_metadata",
                        "ADMIN only: list registered SQL source IDs/names/dialects. With"
                            + " dataSourceId list tables; with table list columns. No user SQL is"
                            + " executed.",
                        "{\"dataSourceId\":{\"type\":\"integer\"},\"table\":{\"type\":\"string\"}}",
                        true,
                        (a, e) -> sqlTools.metadata(a)));
        extensions.forEach(this::register);
    }

    private interface Handler {
        Object run(JsonNode args, Execution e);
    }

    private Tool tool(
            String name, String description, String properties, boolean admin, Handler handler) {
        return new Tool() {
            public String name() {
                return name;
            }

            public String description() {
                return description;
            }

            public String parameters() {
                var schema = AssistantJson.MAPPER.createObjectNode();
                schema.put("type", "object");
                schema.set("properties", AssistantJson.read(properties));
                schema.put("additionalProperties", false);
                var required = schema.putArray("required");
                switch (name) {
                    case "read_selection" -> required.add("index");
                    case "propose_sql" -> {
                        required.add("dataSourceId");
                        required.add("sql");
                    }
                    case "propose_page" -> required.add("changes");
                    default -> {}
                }
                return AssistantJson.write(schema);
            }

            public boolean available() {
                return settings.dataRouteApproved() && (!admin || identity.admin());
            }

            public Object execute(JsonNode args, Execution e) {
                return handler.run(args, e);
            }
        };
    }

    private void register(Tool t) {
        if (registry.putIfAbsent(t.name(), t) != null)
            throw new IllegalStateException("Duplicate assistant tool");
    }

    public List<Map<String, Object>> definitions() {
        return registry.values().stream()
                .filter(Tool::available)
                .map(
                        t ->
                                Map.<String, Object>of(
                                        "type",
                                        "function",
                                        "function",
                                        Map.of(
                                                "name",
                                                t.name(),
                                                "description",
                                                t.description(),
                                                "parameters",
                                                AssistantJson.plain(
                                                        AssistantJson.read(t.parameters())))))
                .toList();
    }

    /** Check model/reference permission before history writes or any record lookup. */
    public void validateReferences(Context context, String model) {
        for (var reference : context.selections()) {
            var rule = policy.require(reference.dataset(), model);
            if ("PAGE_QUERY".equals(rule.sourceMode())
                    && (reference.componentId() == null
                            || reference.componentId().isBlank()
                            || reference.componentId().length() > 200))
                throw new IllegalArgumentException("assistant.selectionBindingRequired");
            if (reference.keys() == null
                    || !reference.keys().keySet().equals(new HashSet<>(rule.keyColumns())))
                throw new IllegalArgumentException("assistant.invalidReference");
            for (String key : rule.keyColumns()) {
                Object value = reference.keys().get(key);
                if (!(value instanceof Number || value instanceof String)
                        || value.toString().isBlank()
                        || value.toString().length() > 200)
                    throw new IllegalArgumentException("assistant.invalidReference");
                AssistantRecords.referenceParameter(
                        value, rule.keyTypes().getOrDefault(key, "AUTO"));
            }
        }
    }

    public List<String> referenceModels(Context context) {
        Set<String> models = null;
        for (var reference : context.selections()) {
            var allowed = new TreeSet<>(policy.require(reference.dataset()).allowedModels());
            if (models == null) models = allowed;
            else models.retainAll(allowed);
        }
        return models == null ? List.of() : List.copyOf(models);
    }

    public void validateCurrentSource(JsonNode source, String model) {
        if (Set.of("PAGE", "DATASET").contains(source.path("kind").asText()))
            pages.requireHistorySource(source);
        if ("DATASET".equals(source.path("kind").asText())) validateHistorySource(source, model);
    }

    private AssistantDataAuthorization requireDataAuthorization() {
        if (dataAuthorization == null) throw new AccessDeniedException("assistant.scopeChanged");
        return dataAuthorization;
    }

    public void validateHistorySource(JsonNode source, String model) {
        var rule = policy.require(source.path("dataset").asText(), model);
        requireDataAuthorization().require(source);
        boolean allowed = false;
        for (var alias : source.path("allowedModels"))
            if (model.equals(alias.asText())) allowed = true;
        if (!allowed
                || source.path("model").asText().isBlank()
                || !rule.allowedModels().contains(model))
            throw new AccessDeniedException("assistant.dataModelChanged");
    }

    public List<Map<String, Object>> definitions(String model) {
        boolean readable =
                policy.rules().stream().anyMatch(rule -> rule.allowedModels().contains(model));
        return definitions().stream()
                .filter(
                        definition ->
                                readable
                                        || !"read_selection"
                                                .equals(
                                                        ((Map<?, ?>) definition.get("function"))
                                                                .get("name")))
                .toList();
    }

    @Transactional
    public Object execute(String name, JsonNode args, Execution e) {
        settings.requireDataRoute();
        identity.requireScope(e.scope());
        var t = registry.get(name);
        if (t == null || !t.available()) throw new AccessDeniedException("assistant.toolBlocked");
        AssistantToolArguments.validate(AssistantJson.read(t.parameters()), args);
        return t.execute(args, e);
    }

    private AssistantPageService.Page page(Execution e) {
        if (e.context().pageId() == null)
            throw new IllegalArgumentException("assistant.contextRequired");
        return pages.snapshot(e.context().pageId(), e.context().draft());
    }

    private Object explain(Execution e) {
        var p = page(e);
        e.sources()
                .add(
                        Map.of(
                                "kind",
                                "PAGE",
                                "pageId",
                                p.pageId(),
                                "version",
                                p.version(),
                                "name",
                                p.name(),
                                "draft",
                                e.context().draft(),
                                "retrievedAt",
                                Instant.now().toString()));
        return Map.of(
                "pageId",
                p.pageId(),
                "name",
                p.name(),
                "version",
                p.version(),
                "editable",
                p.editable(),
                "outline",
                AssistantPageOutline.of(p.layout()));
    }

    private Object propose(JsonNode a, Execution e) {
        if (e.context().pageId() == null)
            throw new IllegalArgumentException("assistant.contextRequired");
        var visible = page(e);
        var p = pages.snapshot(e.context().pageId(), true);
        if (!visible.hash().equals(p.hash()))
            throw new IllegalArgumentException("assistant.draftDiffers");
        var proposal = pages.proposal(p, a.path("changes"));
        e.proposals().add(proposal);
        return Map.of(
                "proposalId",
                proposal.get("id"),
                "status",
                "Awaiting explicit user acceptance; publish is separate.");
    }
}
