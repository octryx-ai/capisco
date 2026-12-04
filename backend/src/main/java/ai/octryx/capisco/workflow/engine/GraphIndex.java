package ai.octryx.capisco.workflow.engine;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

import static ai.octryx.capisco.workflow.engine.NodeOutcome.DEFAULT_HANDLE;

/** Lookup of nodes by id and edges by source; keeps the original lists as the graph snapshot. */
final class GraphIndex {

    private final Map<String, Map<String, Object>> nodesById = new HashMap<>();
    private final Map<String, List<Map<String, Object>>> edgesBySource = new HashMap<>();
    private final List<Map<String, Object>> allNodes;
    private final List<Map<String, Object>> allEdges;

    GraphIndex(List<Map<String, Object>> nodes, List<Map<String, Object>> edges) {
        this.allNodes = nodes != null ? new ArrayList<>(nodes) : new ArrayList<>();
        this.allEdges = edges != null ? new ArrayList<>(edges) : new ArrayList<>();
        if (nodes != null) {
            for (Map<String, Object> node : nodes) {
                Object id = node.get("id");
                if (id != null) {
                    nodesById.put(String.valueOf(id), node);
                }
            }
        }
        if (edges != null) {
            for (Map<String, Object> edge : edges) {
                Object source = edge.get("source");
                if (source != null) {
                    edgesBySource.computeIfAbsent(String.valueOf(source), k -> new ArrayList<>()).add(edge);
                }
            }
        }
    }

    List<Map<String, Object>> nodes() {
        return allNodes;
    }

    List<Map<String, Object>> edges() {
        return allEdges;
    }

    Map<String, Object> node(String id) {
        return nodesById.get(id);
    }

    boolean hasNode(String id) {
        return nodesById.containsKey(id);
    }

    Map<String, Object> findByType(String type) {
        return nodesById.values().stream()
                .filter(n -> type.equals(n.get("type")))
                .findFirst()
                .orElse(null);
    }

    /**
     * Outgoing edges of a node for a handle. "success", "output" and "continue" fall back to the
     * default edges (no, empty or "output" sourceHandle).
     */
    List<Map<String, Object>> outgoing(String nodeId, String handle) {
        List<Map<String, Object>> all = edgesBySource.getOrDefault(nodeId, List.of());
        List<Map<String, Object>> matched = all.stream().filter(e -> handleMatches(e, handle)).toList();
        if (matched.isEmpty() && ("success".equals(handle) || DEFAULT_HANDLE.equals(handle) || "continue".equals(handle))) {
            return all.stream().filter(e -> handleMatches(e, DEFAULT_HANDLE)).toList();
        }
        return matched;
    }

    private static boolean handleMatches(Map<String, Object> edge, String handle) {
        Object sourceHandle = edge.get("sourceHandle");
        String sh = sourceHandle != null ? String.valueOf(sourceHandle) : null;
        if (DEFAULT_HANDLE.equals(handle)) {
            return sh == null || sh.isBlank() || DEFAULT_HANDLE.equals(sh);
        }
        return handle.equals(sh);
    }
}
