package ai.octryx.capisco.workflow.engine;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Map;

/** Routes a node by its type to the executor responsible for it. */
final class NodeDispatcher {

    private static final Logger logger = LoggerFactory.getLogger(NodeDispatcher.class);

    private final EngineServices services;
    private final FlowNodes flow;
    private final IterationNodes iteration;
    private final PausingNodes pausing;
    private final IntegrationNodes integration;
    private final DataNodes dataNodes;
    private final LockNodes locks;

    NodeDispatcher(GraphRunner runner) {
        this.services = runner.services;
        this.flow = new FlowNodes(runner);
        this.iteration = new IterationNodes(runner);
        this.pausing = new PausingNodes(runner);
        this.integration = new IntegrationNodes(runner);
        this.dataNodes = new DataNodes(runner);
        this.locks = new LockNodes(runner);
    }

    NodeOutcome dispatch(Map<String, Object> node, Map<String, Object> data, Map<String, Object> configuration,
                         String nodeId, String type, GraphIndex graph, RunState state) {
        Map<String, Object> vars = state.vars;
        switch (type) {
            case "startNode":
                state.addStep(type, nodeId, "success", "Execution started");
                return NodeOutcome.ok();
            case "scriptNode":
            case "actionNode":
                return integration.script(data, nodeId, type, state);
            case "conditionalNode":
                return flow.conditional(configuration, nodeId, state);
            case "expressionNode":
                return simple(type, nodeId, state, services.expressionNodeService.evaluate(configuration, vars), configuration);
            case "decisionTableNode":
                return simple(type, nodeId, state, services.decisionTableNodeService.evaluate(configuration, vars), configuration);
            case "aggregatorNode":
                return simple(type, nodeId, state, services.aggregatorNodeService.evaluate(configuration, vars), configuration);
            case "functionNode":
                return simple(type, nodeId, state, services.functionNodeService.evaluate(configuration, vars), configuration);
            case "joinNode":
                return simple(type, nodeId, state, services.joinNodeService.evaluate(configuration, vars), configuration);
            case "validationNode":
                return validation(configuration, nodeId, type, graph, state);
            case "transformNode":
            case "dataTransformNode":
                return simple(type, nodeId, state, services.transformNodeService.evaluate(configuration, vars), configuration);
            case "keyValueNode":
                return simple(type, nodeId, state, services.keyValueNodeService.execute(configuration, vars), configuration);
            case "dataQueryNode":
                return simple(type, nodeId, state, services.dataQueryNodeService.execute(configuration, vars));
            case "authorizationNode":
                return flow.authorization(configuration, nodeId, state);
            case "deadlineNode":
                return simple(type, nodeId, state, services.deadlineNodeService.execute(configuration, vars));
            case "parallelNode":
                return flow.parallel(configuration, graph, nodeId, state);
            case "waitForEventNode":
                return pausing.waitForEvent(configuration, graph, nodeId, state);
            case "auditNode":
                return integration.audit(configuration, nodeId, state);
            case "httpRequestNode":
                return integration.http(configuration, nodeId, state);
            case "responseNode":
                return integration.response(configuration, nodeId, state);
            case "eventNode":
                return integration.event(data, nodeId, state);
            case "connectorNode":
                return integration.connector(configuration, nodeId, state);
            case "listEntryNode":
                return integration.listEntry(configuration, nodeId, state);
            case "tenantPropertyNode":
                return integration.tenantProperty(configuration, nodeId, state);
            case "queueNode":
                return integration.queue(configuration, nodeId, state);
            case "timerNode":
                return pausing.timer(configuration, nodeId, state);
            case "approvalNode":
                return pausing.approval(configuration, nodeId, state);
            case "loopNode":
                return iteration.loop(configuration, nodeId, graph, state);
            case "subflowNode":
                return flow.subflow(configuration, nodeId, state);
            case "mappingNode":
                return dataNodes.mapping(configuration, nodeId, state);
            case "upsertNode":
                return dataNodes.upsert(configuration, nodeId, state);
            case "batchNode":
                return iteration.batch(configuration, graph, nodeId, state);
            case "idempotencyNode":
                return dataNodes.idempotency(configuration, nodeId, state);
            case "compensationNode":
                return dataNodes.compensation(configuration, nodeId, state);
            case "lockNode":
                return locks.lock(configuration, nodeId, state);
            case "errorHandlerNode":
                return flow.errorHandler(configuration, nodeId, state);
            case "extensionNode":
                if (services.extensionNodes == null) return NodeOutcome.fail("Extension nodes are not available");
                return simple(type, nodeId, state,
                        services.extensionNodes.run(nodeId, data, configuration, state.vars, state.context));
            default:
                logger.warn("Unsupported node type '{}' - passing through", type);
                state.addStep(type, nodeId, "success", "Unsupported node type - passed through");
                return NodeOutcome.ok();
        }
    }

    /** With failOnInvalid an invalid result stops the flow instead of only being counted. */
    private NodeOutcome validation(Map<String, Object> configuration, String nodeId, String type,
                                   GraphIndex graph, RunState state) {
        Map<String, Object> result = services.validationNodeService.evaluate(configuration, state.withoutInputShadows(graph));
        if (Boolean.TRUE.equals(configuration.get("failOnInvalid"))
                && result.get("invalidCount") instanceof Number count
                && count.intValue() > 0) {
            Object messages = result.get("messages");
            String text = messages instanceof List<?> l && !l.isEmpty()
                    ? String.join("; ", l.stream().map(String::valueOf).toList())
                    : "The check failed";
            state.vars.put(nodeId, result);
            return NodeOutcome.fail(text);
        }
        return simple(type, nodeId, state, result);
    }

    /** Stores a node service result; a result with success=false and an error fails the node. */
    /**
     * Like {@link #simple(String, String, RunState, Map)}; a name in the node's "outputVar" or "resultVar" keeps the
     * node's data (or its result value) under that variable as well, as the editor's "keep the result as" promises.
     */
    static NodeOutcome simple(String type, String nodeId, RunState state, Map<String, Object> result,
                              Map<String, Object> configuration) {
        NodeOutcome outcome = simple(type, nodeId, state, result);
        Object named = configuration == null ? null
                : configuration.get("outputVar") instanceof String o && !o.isBlank() ? o : configuration.get("resultVar");
        if (result != null && named instanceof String name && !name.isBlank() && !name.strip().equals(nodeId)
                && state.vars.get(nodeId) == result) {
            Object value = result.containsKey("data") ? result.get("data") : result.containsKey("result") ? result.get("result") : result;
            state.vars.put(name.strip(), value);
        }
        return outcome;
    }

    static NodeOutcome simple(String type, String nodeId, RunState state, Map<String, Object> result) {
        if (result == null) {
            return NodeOutcome.fail("Node service returned no result");
        }
        if (Boolean.FALSE.equals(result.get("success")) && result.get("error") != null) {
            return NodeOutcome.fail(String.valueOf(result.get("error")));
        }
        state.vars.put(nodeId, result);
        if (result.containsKey("result")) {
            state.vars.put("lastResult", result.get("result"));
        }
        state.addStep(type, nodeId, "success", "Node executed successfully");
        return NodeOutcome.ok();
    }
}
