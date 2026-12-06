package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.moduleapi.connector.OperationKind;
import ai.octryx.capisco.moduleapi.connector.ConnectorException;
import ai.octryx.capisco.connector.ConnectorRegistry;
import org.springframework.stereotype.Service;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Runs one connector operation ({@code operation}, optional {@code targetRef}, {@code params}, {@code limit})
 * with the rights of the user the flow runs for. A dry run does no I/O.
 */
@Service
public class ConnectorNodeService {

    private final ConnectorRegistry registry;

    public ConnectorNodeService(ConnectorRegistry registry) {
        this.registry = registry;
    }

    public Map<String, Object> execute(Map<String, Object> config, Map<String, Object> context, boolean dryRun) {
        String id = String.valueOf(config.getOrDefault("operation", ""));
        var bound = registry.operation(id).orElseThrow(() -> new IllegalArgumentException("connector.unknown: " + id));
        Object targetRef = config.get("targetRef");
        if (targetRef != null && !String.valueOf(targetRef).isBlank() && !bound.target().targetRef().equals(String.valueOf(targetRef))) {
            throw new IllegalArgumentException("connector.targetMismatch: " + id);
        }
        var raw = new LinkedHashMap<String, Object>();
        if (config.get("params") instanceof Map<?, ?> given) {
            given.forEach((k, v) -> {
                Object value = WorkflowValueResolver.resolve(v, context);
                if (value != null) raw.put(String.valueOf(k), value instanceof Map || value instanceof List ? null : value);
            });
        }
        try {
            var params = registry.validate(id, raw);
            if (dryRun) {
                return Map.of("success", true, "dryRun", true, "operation", id, "wouldDo",
                        (bound.operation().kind() == OperationKind.WRITE ? "Write via " : "Read via ") + id);
            }
            if (bound.operation().kind() == OperationKind.READ) {
                int limit = config.get("limit") instanceof Number n ? Math.max(1, Math.min(n.intValue(), 5000)) : 1000;
                var rows = registry.read(id, params, limit, "workflow");
                return Map.of("success", true, "operation", id, "rows", rows.rows(), "rowCount", rows.rows().size(), "hasMore", rows.hasMore());
            }
            var result = new LinkedHashMap<String, Object>(registry.write(id, params, "workflow"));
            result.put("success", true);
            result.put("operation", id);
            result.put("connectorWrite", true);
            return result;
        } catch (ConnectorException e) {
            throw new IllegalStateException("connector." + e.code() + ": " + e.getMessage());
        }
    }
}
