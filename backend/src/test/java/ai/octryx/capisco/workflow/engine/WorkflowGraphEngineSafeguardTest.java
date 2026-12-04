package ai.octryx.capisco.workflow.engine;

import ai.octryx.capisco.connector.ConnectorContract;
import ai.octryx.capisco.connector.ConnectorHttp;
import ai.octryx.capisco.connector.ConnectorRegistry;
import ai.octryx.capisco.moduleapi.connector.*;
import ai.octryx.capisco.workflow.model.WorkflowIdempotencyKey;
import ai.octryx.capisco.workflow.repository.WorkflowIdempotencyKeyRepository;
import ai.octryx.capisco.workflow.service.ClientRunInput;
import ai.octryx.capisco.workflow.service.ConnectorNodeService;
import ai.octryx.capisco.workflow.service.TenantPropertyNodeService;
import ai.octryx.capisco.workflow.service.WorkflowIdempotencyService;
import ai.octryx.capisco.workflow.service.WorkflowValueResolver;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import org.springframework.security.authentication.UsernamePasswordAuthenticationToken;
import org.springframework.security.core.authority.SimpleGrantedAuthority;
import org.springframework.security.core.context.SecurityContextHolder;

import java.lang.reflect.Proxy;
import java.time.Duration;
import java.util.*;

import static org.junit.jupiter.api.Assertions.*;

/** Idempotency, validation, connectors and tenant properties inside a flow. */
class WorkflowGraphEngineSafeguardTest extends WorkflowExecutionFixture {

    @Test
    @DisplayName("Idempotency: the same operation runs over the duplicate output the second time")
    void idempotencyLetsItThroughOnlyOnce() throws Exception {
        Set<String> seen = new HashSet<>();
        var service = new WorkflowIdempotencyService(null) {
            @Override
            public Map<String, Object> remember(String scope, String key, String note) {
                boolean fresh = seen.add(scope + "|" + key);
                Map<String, Object> out = new HashMap<>();
                out.put("firstTime", fresh);
                out.put("key", key);
                return out;
            }
        };
        engine.setIdempotencyService(service);

        Map<String, Object> cfg = new HashMap<>();
        cfg.put("key", "${orderId}");
        cfg.put("scope", "test");

        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("once", "idempotencyNode", cfg),
                nodeWithConfig("processing", "responseNode", new HashMap<>()),
                nodeWithConfig("skipped", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(
                edge("start", "once", null),
                edge("once", "processing", null),
                edge("once", "skipped", "duplicate"));

        Map<String, Object> input = new HashMap<>();
        input.put("orderId", "ORD-1042");

        Map<String, Object> firstRun = engine.execute(nodes, edges, input, new HashMap<>());
        Map<String, Object> secondRun = engine.execute(nodes, edges, input, new HashMap<>());

        assertTrue(pathContains(firstRun, "processing is running"),
                "the first run has to process: " + firstRun.get("executionPath"));
        assertTrue(pathContains(secondRun, "has already been processed"),
                "the second run has to be skipped: " + secondRun.get("executionPath"));
    }

    @Test
    @DisplayName("Idempotency: a dry run records nothing, so the real run after it still processes")
    void idempotencyDryRunOnlySimulates() throws Exception {
        Map<String, WorkflowIdempotencyKey> stored = new HashMap<>();
        var repository = (WorkflowIdempotencyKeyRepository)
                Proxy.newProxyInstance(getClass().getClassLoader(),
                        new Class<?>[]{WorkflowIdempotencyKeyRepository.class},
                        (proxy, method, args) -> switch (method.getName()) {
                            case "findByScopeAndKey" -> Optional.ofNullable(stored.get(args[0] + "|" + args[1]));
                            case "save" -> {
                                var k = (WorkflowIdempotencyKey) args[0];
                                stored.put(k.getScope() + "|" + k.getKey(), k);
                                yield k;
                            }
                            default -> throw new UnsupportedOperationException(method.getName());
                        });
        engine.setIdempotencyService(new WorkflowIdempotencyService(repository));

        Map<String, Object> cfg = new HashMap<>();
        cfg.put("key", "${orderId}");
        cfg.put("scope", "close");
        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("once", "idempotencyNode", cfg),
                nodeWithConfig("work", "responseNode", new HashMap<>()),
                nodeWithConfig("skipped", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(
                edge("start", "once", null), edge("once", "work", null), edge("once", "skipped", "duplicate"));

        var rehearsal = engine.execute(nodes, edges, new HashMap<>(Map.of("orderId", "ORD-1", "_dryRun", true)), new HashMap<>());
        assertTrue(stored.isEmpty(), "a dry run must not record the key");
        assertTrue(pathContains(rehearsal, "processing is running"));
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> planned = (List<Map<String, Object>>) rehearsal.get("plannedChanges");
        assertEquals("idempotencyNode", planned.get(0).get("nodeType"));

        var real = engine.execute(nodes, edges, new HashMap<>(Map.of("orderId", "ORD-1")), new HashMap<>());
        assertTrue(pathContains(real, "processing is running"), "the real run after the rehearsal still processes");
        assertEquals(1, stored.size());
        var repeat = engine.execute(nodes, edges, new HashMap<>(Map.of("orderId", "ORD-1")), new HashMap<>());
        assertTrue(pathContains(repeat, "has already been processed"));
    }

    @Test
    @DisplayName("A dry-run switch in client input is dropped, so the run writes for real")
    void clientDryRunSwitchDoesNotRehearse() {
        Set<String> stored = new HashSet<>();
        engine.setIdempotencyService(new WorkflowIdempotencyService(null) {
            @Override
            public Map<String, Object> remember(String scope, String key, String note) {
                stored.add(scope + "|" + key);
                return new HashMap<>(Map.of("firstTime", true, "key", key));
            }
        });
        Map<String, Object> cfg = new HashMap<>(Map.of("key", "${orderId}", "scope", "close"));
        List<Map<String, Object>> nodes = List.of(node("start", "startNode", null),
                nodeWithConfig("once", "idempotencyNode", cfg), nodeWithConfig("work", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(edge("start", "once", null), edge("once", "work", null));

        var run = engine.execute(nodes, edges, new HashMap<>(ClientRunInput.withoutControlKeys(
                Map.of("orderId", "ORD-7", "_dryRun", true))), new HashMap<>());

        assertEquals(Set.of("close|ORD-7"), stored, "the step must have run for real");
        assertFalse(run.get("plannedChanges") instanceof List<?> planned && !planned.isEmpty(),
                "nothing may be only planned: " + run.get("plannedChanges"));
    }

    @Test
    @DisplayName("validationNode: an input named like a step that has not run cannot stand in for its result")
    void validationPathIgnoresInputsPosingAsStepResults() {
        Map<String, Object> rule = Map.of("field", "nextState.data.0.under_review", "ruleType", "pattern",
                "value", "^true$", "message", "Not under review.");
        Map<String, Object> cfg = new HashMap<>();
        cfg.put("validationRules", List.of(rule));
        cfg.put("failOnInvalid", true);
        List<Map<String, Object>> nodes = List.of(
                node("start", "startNode", null),
                nodeWithConfig("check", "validationNode", cfg),
                nodeWithConfig("close", "responseNode", new HashMap<>()),
                // The step whose result the check means - on a path this run does not take.
                nodeWithConfig("nextState", "responseNode", new HashMap<>()));
        List<Map<String, Object>> edges = List.of(edge("start", "check", null), edge("check", "close", null));

        Map<String, Object> forged = new HashMap<>();
        forged.put("nextState", Map.of("data", List.of(Map.of("under_review", true))));
        forged.put("nextState.data.0.under_review", true);
        var result = engine.execute(nodes, edges, forged, defaultContext());
        assertNotEquals("completed", result.get("status"), "inputs must not satisfy the check: " + result.get("executionPath"));
    }

    /** A connector that answers from memory - the engine test is about the node, not HTTP. */
    private static final class InMemoryConnector implements Connector {
        final List<Map<String, String>> calls = new ArrayList<>();
        @Override public String id() { return "memory"; }
        @Override public String label() { return "Memory"; }
        @Override public Set<AuthMode> authModes() {
            return EnumSet.of(AuthMode.NONE);
        }
        @Override public List<ConnectorOperation> operations(
                ConnectorTarget target) {
            return List.of(new ConnectorOperation() {
                @Override public String id() { return "items"; }
                @Override public OperationKind kind() {
                    return OperationKind.READ;
                }
                @Override public String label() { return "Items"; }
                @Override public List<ConnectorParam> params() {
                    return List.of(new ConnectorParam("prefix", false, "Prefix", null, 40));
                }
                @Override public List<ConnectorColumn> columns() {
                    return List.of(new ConnectorColumn("name",
                            ColumnType.string, "Name"));
                }
                @Override public ConnectorRows read(
                        ConnectorCall call) {
                    calls.add(call.params());
                    return new ConnectorRows(
                            List.of(Map.of("name", call.params().getOrDefault("prefix", "") + "orders")), false, "memory");
                }
            });
        }
    }

    @Test
    @DisplayName("A connector node reads through the registry and later nodes use its rows")
    void connectorNodeRunsInTheEngine() {
        var connector = new InMemoryConnector();
        var target = new ConnectorContract.TargetConfig("catalog", "memory", "Catalog",
                "TEST", "http://catalog:5000", "NONE", List.of("USER"), List.of(), List.of());
        var registry = new ConnectorRegistry(List.of(connector), List.of(target), List.of(), false,
                new ConnectorHttp(Duration.ofSeconds(1), Duration.ofSeconds(1), 1000),
                (a, b, c) -> { });
        engine.setConnectorNodeService(new ConnectorNodeService(registry));
        SecurityContextHolder.getContext().setAuthentication(
                new UsernamePasswordAuthenticationToken("flow", "n/a",
                        List.of(new SimpleGrantedAuthority("ROLE_USER"))));
        try {
            Map<String, Object> read = new HashMap<>();
            read.put("operation", "connector.catalog.items");
            read.put("params", Map.of("prefix", "${input.prefix}"));
            Map<String, Object> map = new HashMap<>();
            map.put("targetVariable", "first");
            map.put("mappings", List.of(Map.of("target", "name", "source", "read.rows.0.name"),
                    Map.of("target", "count", "source", "read.rowCount")));
            List<Map<String, Object>> nodes = List.of(node("start", "startNode", null),
                    nodeWithConfig("read", "connectorNode", read), nodeWithConfig("map", "mappingNode", map));
            List<Map<String, Object>> edges = List.of(edge("start", "read", null), edge("read", "map", null));
            Map<String, Object> input = new HashMap<>();
            input.put("prefix", "csv-");

            Map<String, Object> result = engine.execute(nodes, edges, input, defaultContext());

            assertEquals(Boolean.TRUE, result.get("success"), String.valueOf(result));
            assertTrue(nodeExecuted(result, "read"));
            assertEquals(List.of(Map.of("prefix", "csv-")), connector.calls, "the parameter came from the flow input");
            @SuppressWarnings("unchecked")
            Map<String, Object> first = (Map<String, Object>) output(result).get("first");
            assertEquals("csv-orders", first.get("name"));
            assertEquals(1, first.get("count"));
        } finally {
            SecurityContextHolder.clearContext();
        }
    }

    /** Typical flow: validation, conditional, one write per branch. */
    @Test
    @DisplayName("tenantPropertyNode: validated input picks the branch; a dry run only plans; a refused write fails the run")
    void tenantPropertyNodeInARegionFlow() {
        var calls = new ArrayList<Object[]>();
        var refuse = new boolean[1];
        engine.setTenantPropertyNodeService(new TenantPropertyNodeService(
                null, null, null, null, null, null, null) {
            @Override
            public Map<String, Object> execute(Map<String, Object> config, Map<String, Object> context, String nodeId, boolean dryRun,
                                               Map<String, Object> flow) {
                if (refuse[0]) throw new IllegalArgumentException("tenantProperty.unknownTarget: alias NOPE");
                Object target = WorkflowValueResolver.resolve(config.get("target"), context);
                calls.add(new Object[]{nodeId, config.get("operation"), target, dryRun, flow.get("workflowId")});
                var out = new HashMap<String, Object>(Map.of("success", true, "property", "region", "targetType", "alias",
                        "target", String.valueOf(target), "changed", true));
                if (dryRun) out.put("wouldDo", "Tenant property: " + config.get("operation") + " region on alias " + target);
                return out;
            }
        });
        List<Map<String, Object>> nodes = List.of(
                node("s1", "startNode", null),
                nodeWithConfig("ok", "validationNode", Map.of("failOnInvalid", true, "validationRules", List.of(
                        Map.of("field", "input.region", "ruleType", "pattern", "value", "^(APAC|EU|ALL|clear)$", "message", "Choose a region")))),
                nodeWithConfig("which", "conditionalNode", Map.of("branches", List.of(Map.of("condition", "'${input.region}' == 'clear'")))),
                nodeWithConfig("clear", "tenantPropertyNode", Map.of("targetType", "alias", "target", "${input.target}", "property", "region",
                        "operation", "clear")),
                nodeWithConfig("set", "tenantPropertyNode", Map.of("targetType", "alias", "target", "${input.target}", "property", "region",
                        "operation", "set", "value", "${input.region}")));
        List<Map<String, Object>> edges = List.of(edge("s1", "ok", null), edge("ok", "which", null),
                edge("which", "clear", "branch-0"), edge("which", "set", "else"));

        var cleared = engine.execute(nodes, edges, new HashMap<>(Map.of("target", "ACME", "region", "clear")), defaultContext());
        assertEquals("completed", cleared.get("status"));
        var set = engine.execute(nodes, edges, new HashMap<>(Map.of("target", "ACME", "region", "EU")), defaultContext());
        assertEquals("completed", set.get("status"));
        assertEquals(List.of("clear|clear|ACME|false|1", "set|set|ACME|false|1"),
                calls.stream().map(c -> c[0] + "|" + c[1] + "|" + c[2] + "|" + c[3] + "|" + c[4]).toList());

        var invalid = engine.execute(nodes, edges, new HashMap<>(Map.of("target", "ACME", "region", "US")), defaultContext());
        assertNotEquals("completed", invalid.get("status"));
        assertEquals(2, calls.size(), "an invalid region never reaches the write");

        var rehearsal = engine.execute(nodes, edges, new HashMap<>(Map.of("target", "ACME", "region", "APAC", "_dryRun", true)), defaultContext());
        assertEquals(Boolean.TRUE, calls.get(2)[3], "the node knows it is a rehearsal");
        @SuppressWarnings("unchecked")
        List<Map<String, Object>> planned = (List<Map<String, Object>>) rehearsal.get("plannedChanges");
        assertEquals("tenantPropertyNode", planned.get(0).get("nodeType"));
        assertEquals("Tenant property: set region on alias ACME", planned.get(0).get("wouldDo"));

        refuse[0] = true;
        var refused = engine.execute(nodes, edges, new HashMap<>(Map.of("target", "NOPE", "region", "APAC")), defaultContext());
        assertNotEquals("completed", refused.get("status"), "a refused write fails the run");
    }
}
