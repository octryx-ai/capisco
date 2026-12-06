package ai.octryx.capisco.mcp.tool;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import ai.octryx.capisco.workflow.controller.WorkflowController;
import ai.octryx.capisco.workflow.dto.WorkflowRequest;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.context.annotation.Lazy;

import java.util.LinkedHashMap;
import java.util.Map;

import static ai.octryx.capisco.mcp.tool.McpToolFactory.*;

/** Workflows behind page actions and forms: composed from the standard nodes, tried as a dry run, then published. */
@Configuration
public class WorkflowTools {

    private final WorkflowController workflows;

    public WorkflowTools(@Lazy WorkflowController workflows) {
        this.workflows = workflows;
    }

    @Bean McpTool listWorkflows() {
        return read("list_workflows", "List workflows", "All workflows (id, name, active, version). Buttons and forms on a page "
                        + "start a workflow by name.", schema(props()), a -> body(workflows.getAllWorkflows(null)));
    }

    @Bean McpTool getWorkflow() {
        return read("get_workflow", "Read a workflow", "A workflow with its draft (nodes and edges) and current published version.",
                schema(props("workflowId", num("Workflow id")), "workflowId"),
                a -> {
                    long id = id(a, "workflowId");
                    Map<String, Object> out = new LinkedHashMap<>();
                    out.put("workflow", body(workflows.getWorkflow(id)));
                    out.put("draft", workflows.getDraftWorkflowVersion(id).getBody());
                    out.put("published", workflows.getCurrentWorkflowVersion(id).getBody());
                    return out;
                });
    }

    @Bean McpTool saveWorkflowDraft() {
        return change("save_workflow_draft", "Save a workflow draft", "Creates a workflow (without workflowId) or saves a new draft of "
                        + "one. Compose it from the standard nodes (dataQueryNode read/write, validationNode, decisionTableNode, "
                        + "conditionalNode, loopNode, keyValueNode, …) instead of special logic. Try it with test_workflow, then "
                        + "publish_workflow.",
                schema(props("workflowId", num("Existing workflow id (omit to create)"), "name", str("Name (pages refer to it)"),
                        "description", str("What it does"), "entryPoint", str("How it is started; default MANUAL (buttons, forms)"),
                        "nodes", arr("Nodes", obj("Node")), "edges", arr("Edges", obj("Edge")),
                        "comment", str("Note for the version history")), "name", "nodes", "edges"),
                a -> {
                    ObjectNode copy = ((ObjectNode) a).deepCopy();
                    copy.remove("workflowId");
                    if (!copy.hasNonNull("entryPoint")) copy.put("entryPoint", "MANUAL");
                    WorkflowRequest request = JSON.convertValue(copy, WorkflowRequest.class);
                    return a.has("workflowId") ? body(workflows.updateWorkflow(id(a, "workflowId"), request))
                            : body(workflows.createWorkflow(request));
                });
    }

    @Bean McpTool testWorkflow() {
        return read("test_workflow", "Dry-run a workflow", "Runs the workflow's draft as a dry run: reads are real, writes are only "
                        + "reported as planned changes. Give the input the page would send (row fields, form inputs).",
                schema(props("workflowId", num("Workflow id"), "input", obj("Input data")), "workflowId"),
                a -> {
                    Map<String, Object> input = a.has("input") ? map(JSON.convertValue(a.get("input"), Map.class)) : new LinkedHashMap<>();
                    input = new LinkedHashMap<>(input);
                    input.put("_dryRun", true);
                    return body(workflows.testDraftWorkflow(id(a, "workflowId"), input));
                });
    }

    @Bean McpTool publishWorkflow() {
        return change("publish_workflow", "Publish a workflow", "Publishes the draft. Only after a successful test_workflow and the "
                        + "user's explicit confirmation (name installation and workflow).",
                schema(props("workflowId", num("Workflow id"), "comment", str("Note"), "userConfirmed", CONFIRMED), "workflowId", "userConfirmed"),
                a -> {
                    requireConfirmed(a, "publishing workflow " + id(a, "workflowId"));
                    return body(workflows.publishWorkflowDraft(id(a, "workflowId"), Map.of("comment", a.path("comment").asText("via MCP"))));
                });
    }
}
