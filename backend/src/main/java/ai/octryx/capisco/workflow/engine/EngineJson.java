package ai.octryx.capisco.workflow.engine;

import com.fasterxml.jackson.databind.ObjectMapper;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toInt;
import static ai.octryx.capisco.workflow.engine.WorkflowContextExpressions.toLong;

/** JSON handling of the engine: sanitizing, graph parsing and the suspension context of paused runs. */
final class EngineJson {

    private static final Logger logger = LoggerFactory.getLogger(EngineJson.class);

    private final ObjectMapper objectMapper;

    EngineJson(ObjectMapper objectMapper) {
        this.objectMapper = objectMapper;
    }

    /** Copy containing only JSON-serializable values; others become their string form. */
    @SuppressWarnings("unchecked")
    Map<String, Object> sanitize(Map<String, Object> map) {
        try {
            return objectMapper.readValue(objectMapper.writeValueAsString(map), Map.class);
        } catch (Exception e) {
            Map<String, Object> copy = new HashMap<>();
            map.forEach((k, v) -> {
                try {
                    objectMapper.writeValueAsString(v);
                    copy.put(k, v);
                } catch (Exception ignored) {
                    copy.put(k, String.valueOf(v));
                }
            });
            return copy;
        }
    }

    @SuppressWarnings("unchecked")
    List<Map<String, Object>> parseNodeList(Object raw) {
        try {
            if (raw == null) {
                return new ArrayList<>();
            }
            if (raw instanceof List) {
                return (List<Map<String, Object>>) raw;
            }
            String json = raw instanceof String ? (String) raw : objectMapper.writeValueAsString(raw);
            return objectMapper.readValue(json,
                    objectMapper.getTypeFactory().constructCollectionType(List.class, Map.class));
        } catch (Exception e) {
            logger.warn("Could not parse workflow graph data: {}", e.getMessage());
            return new ArrayList<>();
        }
    }

    Map<String, Object> suspensionContext(RunState state) {
        Map<String, Object> contextData = new HashMap<>();
        contextData.put("vars", sanitize(state.vars));
        contextData.put("context", sanitize(state.context));
        contextData.put("executionPath", new ArrayList<>(state.path));
        contextData.put("input", sanitize(state.input));
        return contextData;
    }

    /** Rebuilds [input, context, vars] from a suspension context, including the legacy flat format. */
    @SuppressWarnings("unchecked")
    static Map<String, Object>[] restoreSuspensionContext(Map<String, Object> contextData) {
        if (contextData == null) {
            return new Map[]{new HashMap<>(), new HashMap<>(), new HashMap<>()};
        }
        Map<String, Object> vars;
        Map<String, Object> context;
        Map<String, Object> input = contextData.get("input") instanceof Map
                ? new HashMap<>((Map<String, Object>) contextData.get("input")) : new HashMap<>();
        if (contextData.get("vars") instanceof Map) {
            vars = new HashMap<>((Map<String, Object>) contextData.get("vars"));
            context = contextData.get("context") instanceof Map
                    ? new HashMap<>((Map<String, Object>) contextData.get("context")) : new HashMap<>();
        } else {
            vars = new HashMap<>(contextData);
            context = new HashMap<>();
            for (String key : new String[]{"workflowId", "workflowVersion", "tenantId", "username", "userRoles"}) {
                if (contextData.containsKey(key)) {
                    context.put(key, contextData.get(key));
                }
            }
        }
        // JSON turns Long into Integer; restore the types the node services cast to.
        if (context.get("workflowId") != null) {
            context.put("workflowId", toLong(context.get("workflowId")));
        }
        if (context.get("workflowVersion") != null) {
            context.put("workflowVersion", toInt(context.get("workflowVersion")));
        }
        return new Map[]{input, context, vars};
    }
}
