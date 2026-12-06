package ai.octryx.capisco.appbuilder;

import ai.octryx.capisco.appbuilder.controller.ActionApprovalController;
import ai.octryx.capisco.appbuilder.service.ApprovalActionExecutor;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.service.WorkflowService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

/**
 * A workflow button with requiresApproval: the run input (row, inputs, page parameters, filters, fixed values) is
 * captured when the request is raised, shown to the approver and run exactly so after the approval.
 */
class ApprovalWorkflowInputTest extends ApprovalServiceFixture {

    private static final ObjectMapper MAPPER = new ObjectMapper();
    private static final String FIXED = "{\"recordId\":\"${param.record_id}\",\"state\":\"${filter.status}\","
            + "\"note\":\"${input.note}\",\"by\":\"${user.username}\",\"action\":\"close\"}";

    /** Input of the last workflow run; nothing runs for real. */
    private Map<String, Object> ranWith;

    private final WorkflowService workflows = new WorkflowService(null, null) {
        @Override
        public Map<String, Object> testWorkflow(Long workflowId, Map<String, Object> inputData) {
            ranWith = inputData;
            return Map.of("success", true);
        }
    };

    private ApprovalActionExecutor executor() {
        Workflow workflow = new Workflow();
        workflow.setId(7L);
        workflow.setName("Close record");
        WorkflowRepository repo = (WorkflowRepository) Proxy.newProxyInstance(getClass().getClassLoader(),
                new Class<?>[]{WorkflowRepository.class},
                (proxy, method, args) -> "findAllByNameIgnoreCase".equals(method.getName())
                        ? java.util.List.of(workflow) : defaultFor(method.getReturnType()));
        return new ApprovalActionExecutor(repo, workflows, null, null, null);
    }

    private static String layout(String workflowInput) throws Exception {
        Map<String, Object> button = new LinkedHashMap<>();
        button.put("id", "btn-close");
        button.put("label", "Close record");
        button.put("actionType", "workflow");
        button.put("workflow", "Close record");
        button.put("requiresApproval", true);
        button.put("workflowFields", "id");
        button.put("workflowInput", workflowInput);
        Map<String, Object> grid = Map.of("id", "comp1", "type", "aggrid",
                "properties", Map.of("actionButtons", MAPPER.writeValueAsString(List.of(button))));
        return MAPPER.writeValueAsString(Map.of("version", 1,
                "containers", List.of(Map.of("id", "c1", "components", List.of(grid)))));
    }

    /** Raises the request through the controller, exactly with the body the grid sends. */
    @SuppressWarnings("unchecked")
    private Map<String, Object> request(List<Map<String, Object>> rows, Map<String, Object> inputs,
                                        Map<String, Object> params) {
        var requester = service(login("requester", Set.of("USER")), executor());
        Map<String, Object> body = new LinkedHashMap<>();
        body.put("pageId", PAGE_ID);
        body.put("componentId", "comp1");
        body.put("buttonId", "btn-close");
        body.put("rows", rows);
        body.put("inputs", inputs);
        body.put("params", params);
        body.put("filters", Map.of("status", "open"));
        return (Map<String, Object>) new ActionApprovalController(requester).create(body).getBody();
    }

    @SuppressWarnings("unchecked")
    private Map<String, Object> approve(Object id) {
        var approver = service(login("reviewer_user", Set.of("USER")), executor());
        return (Map<String, Object>) new ActionApprovalController(approver).approve((Long) id, Map.of()).getBody();
    }

    @SuppressWarnings("unchecked")
    private static Map<String, Object> storedInput(Map<String, Object> view) throws Exception {
        return (Map<String, Object>) MAPPER.readValue((String) view.get("payloadJson"), Map.class).get("workflowInput");
    }

    @Test
    @DisplayName("The page parameter of the request reaches the approved run, with the grid's input shape")
    void pageParameterReachesTheApprovedRun() throws Exception {
        layoutJson = layout(FIXED);
        var created = request(List.of(Map.of("id", 1, "secret", "hidden")), Map.of("note", "checked"),
                Map.of("record_id", "R-7"));

        assertEquals("EXECUTED", approve(created.get("id")).get("status"));
        assertEquals(Map.of("id", 1, "note", "checked", "recordId", "R-7", "state", "open", "by", "requester",
                "action", "close", "rows", List.of(Map.of("id", 1)), "rowCount", 1), ranWith);
    }

    @Test
    @DisplayName("The approver sees the captured input, and exactly that runs even when the layout changes meanwhile")
    void approverSeesWhatRuns() throws Exception {
        layoutJson = layout(FIXED);
        var created = request(List.of(), Map.of(), Map.of("record_id", "R-7"));
        Map<String, Object> shown = storedInput(created);
        assertEquals("R-7", shown.get("recordId"));
        assertEquals(0, shown.get("rowCount"));

        layoutJson = layout("{\"recordId\":\"R-other\",\"action\":\"delete\"}");
        approve(created.get("id"));
        assertEquals(shown, ranWith);
    }

    @Test
    @DisplayName("Parameters stay single values: no extra keys, no other user, no control keys")
    void parametersCannotInjectIntoTheInput() throws Exception {
        layoutJson = layout("{\"recordId\":\"${param.record_id}\",\"count\":${param.count},"
                + "\"by\":\"${user.username}\",\"tenant\":\"${user.tenant.id}\"}");
        String quoted = "R\",\"approved\":true,\"x\":\"";
        String listed = "1, \"admin\": true";
        var created = request(List.of(Map.of("id", 2, "user.username", "boss")), Map.of("_dryRun", true),
                Map.of("record_id", quoted, "count", listed, "user.username", "boss", "nested", Map.of("a", 1)));
        approve(created.get("id"));

        assertEquals(quoted, ranWith.get("recordId"));
        assertEquals(listed, ranWith.get("count"));
        assertEquals("requester", ranWith.get("by"));
        assertEquals("", ranWith.get("tenant"));
        assertEquals(Set.of("id", "recordId", "count", "by", "tenant", "rows", "rowCount"), ranWith.keySet());
    }

    @Test
    @DisplayName("Fixed values that are not a JSON object refuse the request, as the direct run does")
    void invalidFixedValuesRefuseTheRequest() throws Exception {
        for (String broken : List.of("{\"recordId\":\"${param.record_id}\"", "[\"${param.record_id}\"]")) {
            layoutJson = layout(broken);
            var e = assertThrows(IllegalArgumentException.class,
                    () -> request(List.of(), Map.of(), Map.of("record_id", "R-7")));
            assertTrue(e.getMessage().contains("not a valid JSON object"), e.getMessage());
        }
        assertTrue(approvals.isEmpty(), "no request may be stored");
    }

    @Test
    @DisplayName("A request raised before inputs were captured still runs with its row and inputs")
    void earlierRequestRunsWithRowAndInputs() throws Exception {
        layoutJson = layout(FIXED);
        var created = request(List.of(), Map.of(), Map.of());
        approvals.get(0).setPayloadJson("{\"rows\":[{\"id\":3}],\"inputs\":{\"note\":\"n\"}}");

        approve(created.get("id"));
        assertEquals(Map.of("id", 3, "note", "n"), ranWith);
    }
}
