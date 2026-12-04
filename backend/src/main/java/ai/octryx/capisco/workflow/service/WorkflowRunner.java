package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.stage.NotOnThisStageException;
import ai.octryx.capisco.stage.StageService;
import ai.octryx.capisco.workflow.engine.WorkflowGraphEngine;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.context.annotation.Lazy;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;

/** Loads a workflow version, runs it on the graph engine and maps the engine result to the public format. */
@Service
class WorkflowRunner {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowRunner.class);
    private static final String[] PAUSE_KEYS = {"pausedNodeId", "pauseReason", "approvalId", "jobId", "scheduledTime"};

    private final WorkflowRepository workflowRepository;
    private final WorkflowVersionRepository versionRepository;
    private final WorkflowGraphEngine graphEngine;
    private final WorkflowExecutionContextFactory contextFactory;
    private final WorkflowExecutionRecorder recorder;
    private final ObjectMapper objectMapper = new ObjectMapper();

    private StageService stageService;

    WorkflowRunner(WorkflowRepository workflowRepository, WorkflowVersionRepository versionRepository,
                   @Lazy WorkflowGraphEngine graphEngine, WorkflowExecutionContextFactory contextFactory,
                   WorkflowExecutionRecorder recorder) {
        this.workflowRepository = workflowRepository;
        this.versionRepository = versionRepository;
        this.graphEngine = graphEngine;
        this.contextFactory = contextFactory;
        this.recorder = recorder;
    }

    /** Optional so plain unit tests can build the runner; in the application it is always there. */
    @Autowired(required = false)
    void setStageService(StageService stageService) {
        this.stageService = stageService;
    }

    /**
     * Deliberately not transactional: a run waits on foreign databases and servers and must not hold
     * a connection of our own pool meanwhile.
     */
    public Map<String, Object> run(Long workflowId, Map<String, Object> inputData, boolean useDraft) {
        logger.info("Testing workflow {} (useDraft={})", workflowId, useDraft);
        Workflow workflow = findWorkflow(workflowId);
        requireStage(workflow);

        WorkflowVersion version;
        if (useDraft && workflow.getDraftVersion() != null) {
            version = versionRepository.findByWorkflowIdAndDraftTrue(workflowId)
                    .orElseThrow(() -> new EntityNotFoundException("Draft version not found for workflow: " + workflowId));
            logger.info("Using draft version {} of workflow '{}'", version.getVersion(), workflow.getName());
        } else {
            version = versionRepository.findByWorkflowIdAndVersion(workflowId, workflow.getCurrentVersion())
                    .orElseThrow(() -> new EntityNotFoundException("Current version not found for workflow: " + workflowId));
            logger.info("Using published version {} of workflow '{}'", version.getVersion(), workflow.getName());
        }
        return runVersionSafely(workflow, version, inputData);
    }

    @Transactional
    public Map<String, Object> runVersion(Long workflowId, Integer version, Map<String, Object> inputData) {
        logger.info("Testing workflow {} version {}", workflowId, version);
        Workflow workflow = findWorkflow(workflowId);
        requireStage(workflow);
        WorkflowVersion workflowVersion = versionRepository.findByWorkflowIdAndVersion(workflowId, version)
                .orElseThrow(() -> new EntityNotFoundException("Version " + version + " not found for workflow: " + workflowId));
        return runVersionSafely(workflow, workflowVersion, inputData);
    }

    /** Runs the version; any failure except a start denial becomes an error result. */
    private Map<String, Object> runVersionSafely(Workflow workflow, WorkflowVersion version,
                                                 Map<String, Object> inputData) {
        logger.info("Executing workflow '{}' (version {}) with {} input fields",
                workflow.getName(), version.getVersion(), inputData == null ? 0 : inputData.size());
        try {
            String nodes = toJsonString(version.getNodesData());
            String edges = toJsonString(version.getEdgesData());
            return executeGraph(workflow, version.getVersion(), nodes, edges, inputData);
        } catch (WorkflowStartDeniedException e) {
            throw e;
        } catch (Exception e) {
            logger.error("Error executing workflow: {}", e.getMessage(), e);
            Map<String, Object> errorResult = new HashMap<>();
            errorResult.put("success", false);
            errorResult.put("error", e.getMessage());
            errorResult.put("errorType", e.getClass().getSimpleName());
            return errorResult;
        }
    }

    private Map<String, Object> executeGraph(Workflow workflow, Integer version, String nodesJson, String edgesJson,
                                             Map<String, Object> inputData) throws JsonProcessingException {
        List<Map<String, Object>> nodes = objectMapper.readValue(nodesJson,
                objectMapper.getTypeFactory().constructCollectionType(List.class, Map.class));
        List<Map<String, Object>> edges = objectMapper.readValue(edgesJson,
                objectMapper.getTypeFactory().constructCollectionType(List.class, Map.class));

        WorkflowStartGuard.checkTrigger(workflow);
        Map<String, Object> context = contextFactory.build(workflow, version, inputData);
        WorkflowStartGuard.checkStartRoles(workflow, nodes, context);

        long start = System.currentTimeMillis();
        Map<String, Object> engineResult = graphEngine.execute(nodes, edges,
                inputData != null ? inputData : new HashMap<>(), context);
        long totalMs = System.currentTimeMillis() - start;

        List<?> executionPath = engineResult.get("executionPath") instanceof List
                ? (List<?>) engineResult.get("executionPath") : List.of();

        Map<String, Object> result = new HashMap<>();
        result.put("success", engineResult.get("success"));
        result.put("status", engineResult.get("status"));
        result.put("workflowId", workflow.getId());
        result.put("workflowName", workflow.getName());
        result.put("version", version);
        result.put("output", engineResult.get("output"));
        result.put("executionPath", executionPath);
        for (String key : new String[]{"response", "error", "summary"}) {
            if (engineResult.containsKey(key)) {
                result.put(key, engineResult.get(key));
            }
        }
        for (String key : PAUSE_KEYS) {
            if (engineResult.containsKey(key)) {
                result.put(key, engineResult.get(key));
            }
        }
        int nodesExecuted = executionPath.size();
        result.put("performance", Map.of(
                "totalTime", String.format(Locale.ROOT, "%.3fs", totalMs / 1000.0),
                "nodesExecuted", nodesExecuted,
                "avgNodeTime", String.format(Locale.ROOT, "%.3fs",
                        nodesExecuted > 0 ? (totalMs / 1000.0) / nodesExecuted : 0.0)));
        logger.info("Workflow '{}' execution finished with status {}", workflow.getName(), engineResult.get("status"));
        recorder.record(workflow, version, inputData, engineResult, context, totalMs, "run", null);
        return result;
    }

    private Workflow findWorkflow(Long workflowId) {
        return workflowRepository.findById(workflowId)
                .orElseThrow(() -> new EntityNotFoundException("Workflow not found with id: " + workflowId));
    }

    /** A workflow marked for other stages does not start here. */
    private void requireStage(Workflow workflow) {
        if (stageService != null && !stageService.allows(workflow.getStages())) {
            throw new NotOnThisStageException("Workflow '" + workflow.getName() + "'");
        }
    }

    /** Stored graph data as a JSON string; Java {@code toString} maps are repaired, failures yield "[]". */
    private String toJsonString(Object obj) {
        if (obj == null) {
            return "[]";
        }
        try {
            if (obj instanceof String str) {
                try {
                    objectMapper.readTree(str);
                    return str;
                } catch (Exception e) {
                    return cleanJsonString(str);
                }
            }
            return objectMapper.writeValueAsString(obj);
        } catch (Exception e) {
            logger.warn("Error converting object to JSON string: {}", e.getMessage());
            return "[]";
        }
    }

    private static String cleanJsonString(String jsonStr) {
        return jsonStr
                .replaceAll("=([^,}\\]]+)", ":\"$1\"")
                .replaceAll(":\"(\\d+(\\.\\d+)?)\"", ":$1")
                .replaceAll(":\"(true|false)\"", ":$1")
                .replaceAll("([{,])\\s*([a-zA-Z0-9_]+):", "$1\"$2\":");
    }
}
