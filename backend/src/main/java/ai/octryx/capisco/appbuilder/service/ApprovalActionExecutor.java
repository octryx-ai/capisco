package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.workflow.service.ClientRunInput;
import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.dataset.service.DatasetWriteService;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.WorkflowService;
import ai.octryx.capisco.connector.OutboundHttp;
import ai.octryx.capisco.datamanagement.datasource.service.KeyValueService;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.moduleapi.connector.ConnectorResponse;
import org.springframework.stereotype.Service;

import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.function.Function;

/**
 * Executes an approved action on the server with configuration from the stored layout. HTTP actions go through
 * the egress-guarded client and never carry the approver's token; writes keep the rules of DatasetWriteService.
 */
@Service
public class ApprovalActionExecutor {

    private static final Duration HTTP_LIMIT = Duration.ofSeconds(30);

    private final WorkflowRepository workflowRepository;
    private final WorkflowService workflowService;
    private final DatasetWriteService datasetWriteService;
    private final KeyValueService keyValueService;
    private final OutboundHttp outbound;
    private final ObjectMapper mapper = new ObjectMapper();

    /** Workspace rules for runs; absent only in tests that build the executor by hand. */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.workflow.service.WorkflowRunScope runScope;

    public ApprovalActionExecutor(WorkflowRepository workflowRepository,
                                  WorkflowService workflowService,
                                  DatasetWriteService datasetWriteService,
                                  KeyValueService keyValueService,
                                  OutboundHttp outbound) {
        this.workflowRepository = workflowRepository;
        this.workflowService = workflowService;
        this.datasetWriteService = datasetWriteService;
        this.keyValueService = keyValueService;
        this.outbound = outbound;
    }

    /** Page parameters and filters of the request, for ${param.x} and ${filter.x} in http, write and kv templates. */
    public record PageValues(Map<String, String> params, Map<String, String> filters) {
        public static final PageValues NONE = new PageValues(Map.of(), Map.of());

        public PageValues {
            params = params == null ? Map.of() : Map.copyOf(params);
            filters = filters == null ? Map.of() : Map.copyOf(filters);
        }
    }

    /** As below, for a button without a page (no workspace decides). */
    public Map<String, Object> execute(JsonNode button, Map<String, Object> row, Map<String, Object> inputs,
                                       Map<String, Object> workflowInput) throws Exception {
        return execute(button, row, inputs, workflowInput, null);
    }

    /**
     * @param button button configuration from the page layout
     * @param row    first row selected by the requester (for ${field})
     * @param inputs dialog inputs of the requester (for ${input.x})
     * @param workflowInput run input captured with the request; a workflow runs with exactly this when present
     * @param pageId the page the button sits on; its workspace decides which workflow a name means
     */
    public Map<String, Object> execute(JsonNode button, Map<String, Object> row, Map<String, Object> inputs,
                                       Map<String, Object> workflowInput, Long pageId) throws Exception {
        return execute(button, row, inputs, workflowInput, pageId, PageValues.NONE);
    }

    /** As above; {@code page} fills ${param.x} and ${filter.x} of http, write and kv templates like a workflow input. */
    public Map<String, Object> execute(JsonNode button, Map<String, Object> row, Map<String, Object> inputs,
                                       Map<String, Object> workflowInput, Long pageId, PageValues page) throws Exception {
        String actionType = text(button, "actionType", "workflow");
        var values = ActionTemplate.values(row, inputs, page.params(), page.filters());
        switch (actionType) {
            case "http":
                return executeHttp(button, values);
            case "write":
                return executeWrite(button, values);
            case "kv":
                return executeKv(button, values);
            case "workflow":
                return executeWorkflow(button, row, inputs, workflowInput, pageId);
            default:
                throw new IllegalArgumentException("Unknown actionType: " + actionType);
        }
    }

    // ------------------------------------------------------------------ kv (Redis/DynamoDB)

    /** Direct service call, so the execution carries the ApprovalExecutionContext for the KV_WRITE policy. */
    @SuppressWarnings("unchecked")
    private Map<String, Object> executeKv(JsonNode button, Function<String, Object> values) throws Exception {
        long datasourceId = button.path("kvDatasourceId").asLong(0);
        String bodyTemplate = text(button, "kvBodyTemplate", null);
        if (datasourceId <= 0 || bodyTemplate == null) {
            throw new IllegalArgumentException("A kv action needs kvDatasourceId and kvBodyTemplate");
        }
        Map<String, Object> request = mapper.readValue(ActionTemplate.json(bodyTemplate, values), Map.class);
        return keyValueService.write(datasourceId, request);
    }

    // ------------------------------------------------------------------ http

    private Map<String, Object> executeHttp(JsonNode button, Function<String, Object> values) {
        String urlTemplate = text(button, "httpUrl", null);
        if (urlTemplate == null || urlTemplate.isBlank()) {
            throw new IllegalArgumentException("The button has no httpUrl");
        }
        if (!urlTemplate.trim().startsWith("http://") && !urlTemplate.trim().startsWith("https://")) {
            throw new IllegalArgumentException("An approved http action needs an absolute http(s) URL; "
                    + "use a write, kv or workflow action for operations of this server");
        }
        String method = text(button, "httpMethod", "GET").toUpperCase();
        String url = ActionTemplate.url(urlTemplate.trim(), values);

        Map<String, String> headers = new LinkedHashMap<>();
        headers.put("Accept", "application/json");
        byte[] body = null;
        String bodyTemplate = text(button, "httpBodyTemplate", null);
        if (bodyTemplate != null && !"GET".equals(method)) {
            headers.put("Content-Type", "application/json");
            body = ActionTemplate.json(bodyTemplate, values).getBytes(StandardCharsets.UTF_8);
        }

        ConnectorResponse answer;
        try {
            answer = outbound.send(method, url, headers, body, HTTP_LIMIT);
        } catch (ConnectorException e) {
            throw new IllegalStateException("HTTP call refused or failed: " + e.getMessage());
        }
        if (!OutboundHttp.ok(answer)) {
            throw new IllegalStateException("HTTP call answered with status " + answer.status());
        }
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("httpStatus", answer.status());
        out.put("body", truncate(answer.text(), 4000));
        return out;
    }

    // ------------------------------------------------------------------ workflow

    private Map<String, Object> executeWorkflow(JsonNode button, Map<String, Object> row, Map<String, Object> inputs,
                                                Map<String, Object> workflowInput, Long pageId) {
        String name = text(button, "workflow", null);
        if (name == null || name.isBlank()) {
            throw new IllegalArgumentException("The button has no workflow name");
        }
        Workflow workflow = runScope != null ? runScope.byNameForApprovedAction(name, pageId)
                : workflowRepository.findAllByNameIgnoreCase(name).stream().findFirst()
                        .orElseThrow(() -> new IllegalArgumentException("Workflow not found: " + name));

        Map<String, Object> input = workflowInput;
        if (input == null) {
            // Requests raised before inputs were captured carry only the row and the dialog inputs.
            input = new HashMap<>(row != null ? row : Map.of());
            if (inputs != null) input.putAll(inputs);
        }
        return workflowService.testWorkflow(workflow.getId(), ClientRunInput.withoutControlKeys(input));
    }

    // ------------------------------------------------------------------ write

    private Map<String, Object> executeWrite(JsonNode button, Function<String, Object> values) throws Exception {
        long datasetId = button.path("writeDatasetId").asLong(0);
        String table = text(button, "writeTable", null);
        String operation = text(button, "writeOperation", "UPDATE");
        if (datasetId <= 0 || table == null || table.isBlank()) {
            throw new IllegalArgumentException("A write action needs writeDatasetId and writeTable");
        }
        Map<String, Object> set = resolveTemplateMap(text(button, "writeValuesTemplate", null), values);
        Map<String, Object> where = resolveTemplateMap(text(button, "writeWhereTemplate", null), values);
        // The local-only rule and the identifier whitelist live in DatasetWriteService
        return datasetWriteService.write(datasetId, operation, table, set, where);
    }

    private Map<String, Object> resolveTemplateMap(String template, Function<String, Object> values) throws Exception {
        if (template == null || template.isBlank()) return new LinkedHashMap<>();
        JsonNode node = mapper.readTree(ActionTemplate.json(template, values));
        Map<String, Object> out = new LinkedHashMap<>();
        node.fields().forEachRemaining(e -> out.put(e.getKey(),
                e.getValue().isValueNode() ? (e.getValue().isNumber() ? e.getValue().numberValue()
                        : e.getValue().isNull() ? null : e.getValue().asText())
                        : e.getValue().toString()));
        return out;
    }

    private static String text(JsonNode node, String field, String fallback) {
        JsonNode v = node.get(field);
        return v != null && !v.isNull() && !v.asText().isBlank() ? v.asText() : fallback;
    }

    private static String truncate(String s, int max) {
        if (s == null) return null;
        return s.length() <= max ? s : s.substring(0, max) + "…";
    }
}
