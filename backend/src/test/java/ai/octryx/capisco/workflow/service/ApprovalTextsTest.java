package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.repository.WorkflowApprovalRepository;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.lang.reflect.Proxy;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Approval title and description carry run values, and the request names the inputs that tell it apart. */
class ApprovalTextsTest {

    private final ObjectMapper json = new ObjectMapper().findAndRegisterModules();

    private final WorkflowApprovalRepository saving = (WorkflowApprovalRepository) Proxy.newProxyInstance(
            getClass().getClassLoader(), new Class<?>[]{WorkflowApprovalRepository.class},
            (proxy, method, args) -> "save".equals(method.getName()) ? args[0] : null);

    private final ApprovalService approvals = new ApprovalService(saving, json, null, null);

    private static Map<String, Object> vars() {
        Map<String, Object> vars = new LinkedHashMap<>();
        vars.put("order", Map.of("id", "WO-1042", "site", "North"));
        vars.put("load_order", Map.of("data", List.of(Map.of("status", "proposed"))));
        return vars;
    }

    @Test
    @DisplayName("Placeholders in title and description are filled from the run variables")
    void placeholdersAreFilled() {
        Map<String, Object> configuration = Map.of(
                "title", "Approve work order ${order.id}",
                "description", "Site ${order.site}, status ${load_order.data.0.status}");

        WorkflowApproval approval = approvals.createApprovalRequest(1L, 1, "approve", "default", "sample.user",
                configuration, Map.of("vars", vars()), Map.of());

        assertEquals("Approve work order WO-1042", approval.getTitle());
        assertEquals("Site North, status proposed", approval.getDescription());
    }

    @Test
    @DisplayName("${path|text} shows the text when the value is missing or blank, and the value otherwise")
    void placeholderDefaults() {
        Map<String, Object> vars = new LinkedHashMap<>(vars());
        vars.put("assignee", "");

        String description = ApprovalTexts.description(Map.of("description",
                "Assigned to ${assignee|nobody}, reviewer ${reviewer|-}, order ${order.id|none}, ${load_order.data.0.status|?}"), vars);

        assertEquals("Assigned to nobody, reviewer -, order WO-1042, proposed", description);
        assertEquals("Reviewer ", ApprovalTexts.title(Map.of("title", "Reviewer ${reviewer|}"), vars));
    }

    @Test
    @DisplayName("Placeholders stay text: a value with code is not run")
    void valuesAreTextOnly() {
        Map<String, Object> vars = Map.of("note", "${order.id} #{1+1} <b>x</b>");

        String title = ApprovalTexts.title(Map.of("title", "Note: ${note}"), vars);

        assertEquals("Note: ${order.id} #{1+1} <b>x</b>", title);
    }

    @Test
    @DisplayName("Configured summary fields name the given values")
    void configuredSummary() throws Exception {
        Map<String, Object> configuration = Map.of("summaryFields",
                List.of("order.id", Map.of("label", "Status", "path", "${load_order.data.0.status}"), "missing.path"));

        WorkflowApproval approval = approvals.createApprovalRequest(1L, 1, "approve", "default", "sample.user",
                configuration, Map.of("vars", vars()), Map.of());

        assertEquals(List.of(Map.of("label", "id", "value", "WO-1042"), Map.of("label", "Status", "value", "proposed")),
                json.readValue(approval.getInputSummary(), List.class));
        assertTrue(json.writeValueAsString(approval).contains("\"inputSummary\":[{"), "sent as JSON, not as text");
    }

    @Test
    @DisplayName("Without configuration the first scalar inputs are shown, internal and nested ones skipped")
    void defaultSummary() {
        Map<String, Object> input = new LinkedHashMap<>();
        input.put("_dryRun", false);
        input.put("orderId", 1042);
        input.put("lines", List.of(1, 2));
        input.put("priority", "high");
        for (int i = 0; i < 6; i++) input.put("extra" + i, i);

        List<Map<String, String>> summary = ApprovalTexts.summary(Map.of(), Map.of(), input);

        assertEquals(ApprovalTexts.MAX_SUMMARY_ITEMS, summary.size());
        assertEquals(Map.of("label", "orderId", "value", "1042"), summary.get(0));
        assertEquals(Map.of("label", "priority", "value", "high"), summary.get(1));
    }

    @Test
    @DisplayName("A workflow that lists more than five summary fields gets all of them, up to twelve")
    void listedSummaryShowsMoreThanFive() {
        Map<String, Object> vars = new LinkedHashMap<>();
        List<String> paths = new java.util.ArrayList<>();
        for (int i = 0; i < 14; i++) {
            vars.put("f" + i, "v" + i);
            paths.add("f" + i);
        }

        List<Map<String, String>> summary = ApprovalTexts.summary(Map.of("summaryFields", paths), vars, Map.of());

        assertEquals(ApprovalTexts.MAX_LISTED_SUMMARY_ITEMS, summary.size());
        assertEquals(Map.of("label", "f7", "value", "v7"), summary.get(7));
    }

    @Test
    @DisplayName("An empty title after filling falls back to the default")
    void emptyTitleFallsBack() {
        assertEquals(ApprovalTexts.DEFAULT_TITLE, ApprovalTexts.title(Map.of("title", "${missing}"), Map.of("x", 1)));
        assertEquals(ApprovalTexts.DEFAULT_TITLE, ApprovalTexts.title(Map.of(), Map.of()));
    }
}
