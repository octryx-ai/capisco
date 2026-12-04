package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.util.List;
import java.util.Map;

/** Freezes the workflow graph onto a job so it later runs exactly the version it was scheduled from. */
final class WorkflowJobSnapshots {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowJobSnapshots.class);
    private static final TypeReference<List<Map<String, Object>>> GRAPH = new TypeReference<>() {};

    private WorkflowJobSnapshots() {
    }

    @SuppressWarnings("unchecked")
    static void capture(WorkflowJob job, WorkflowVersion version, ObjectMapper objectMapper) {
        try {
            List<Map<String, Object>> nodes = objectMapper.convertValue(
                    objectMapper.readTree(toJsonString(version.getNodesData(), objectMapper)), GRAPH);
            List<Map<String, Object>> edges = objectMapper.convertValue(
                    objectMapper.readTree(toJsonString(version.getEdgesData(), objectMapper)), GRAPH);

            job.setWorkflowNodesSnapshot(nodes);
            job.setWorkflowEdgesSnapshot(edges);
            job.setNodeDefinitionSnapshot(nodes.stream()
                    .filter(node -> job.getNodeId().equals(node.get("id")))
                    .findFirst()
                    .orElse(null));
            if (job.getContextData() != null && job.getContextData().containsKey("executionPath")) {
                job.setExecutionPathSnapshot((List<Map<String, Object>>) job.getContextData().get("executionPath"));
            }
            logger.debug("Created workflow snapshot for job {} with {} nodes and {} edges",
                    job.getJobId(), nodes.size(), edges.size());
        } catch (Exception e) {
            logger.error("Failed to create workflow snapshot for job {}: {}", job.getJobId(), e.getMessage(), e);
            throw new RuntimeException("Failed to create workflow snapshot", e);
        }
    }

    /** Stored graph data as JSON; anything unreadable counts as an empty graph. */
    private static String toJsonString(Object obj, ObjectMapper objectMapper) {
        if (obj == null) {
            return "[]";
        }
        try {
            if (obj instanceof String str) {
                try {
                    objectMapper.readTree(str);
                    return str;
                } catch (Exception e) {
                    return "[]";
                }
            }
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            logger.warn("Error converting object to JSON string: {}", e.getMessage());
            return "[]";
        }
    }
}
