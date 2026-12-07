package ai.octryx.capisco.workflow.service;

import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class RunValuesTest {

    final Map<String, Object> vars = Map.of(
            "load_orders", Map.of("success", true, "rowCount", 1, "data", List.of(Map.of("id", 1))),
            "plain", List.of(Map.of("id", 2)),
            "order", Map.of("items", List.of(Map.of("sku", "A"))));

    @Test
    @DisplayName("A variable, a dotted path, ${...} and a node result (its data) all name the rows")
    void find() {
        assertEquals(List.of(Map.of("id", 2)), RunValues.find(vars, "plain"));
        assertEquals(List.of(Map.of("id", 1)), RunValues.find(vars, "load_orders"), "a node result is its data");
        assertEquals(List.of(Map.of("id", 1)), RunValues.find(vars, "${load_orders.data}"));
        assertEquals(Map.of("sku", "A"), RunValues.find(vars, "order.items.0"));
        assertNull(RunValues.find(vars, "missing.path"));
    }

    @Test
    @DisplayName("Join and aggregate read the rows of earlier data nodes by name")
    void joinAndAggregateFromNodeResults() {
        Map<String, Object> run = Map.of(
                "orders", Map.of("success", true, "data", List.of(Map.of("cid", 1, "amount", 5), Map.of("cid", 1, "amount", 7))),
                "customers", Map.of("success", true, "data", List.of(Map.of("id", 1, "name", "Ann"))));
        Map<String, Object> joined = new JoinNodeService().evaluate(Map.of("leftVar", "orders", "rightVar", "customers",
                "leftKey", "cid", "rightKey", "id"), run);
        assertEquals(2, ((List<?>) joined.get("data")).size());
        Map<String, Object> sum = new AggregatorNodeService().evaluate(Map.of("inputVar", "orders.data",
                "aggregations", List.of(Map.of("type", "sum", "field", "amount", "as", "total"))), run);
        assertEquals(12.0, ((Number) ((Map<?, ?>) ((List<?>) sum.get("data")).get(0)).get("total")).doubleValue());
    }
}
