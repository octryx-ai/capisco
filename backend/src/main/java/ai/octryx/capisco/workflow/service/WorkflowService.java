package ai.octryx.capisco.workflow.service;

import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import ai.octryx.capisco.workflow.dto.WorkflowDTO;
import ai.octryx.capisco.workflow.dto.WorkflowRequest;
import ai.octryx.capisco.workflow.dto.WorkflowVersionDTO;
import ai.octryx.capisco.workflow.model.Workflow;
import ai.octryx.capisco.workflow.model.WorkflowVersion;
import ai.octryx.capisco.workflow.repository.WorkflowRepository;
import ai.octryx.capisco.workflow.repository.WorkflowVersionRepository;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * Workflow definitions and versions (create, draft, publish) plus the entry points for running them.
 */
@Service
public class WorkflowService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowService.class);

    /** The role that may trigger a system run, which processes all tenants. */
    public static final String ROLE_SYSTEM = "SYSTEM";

    private final WorkflowRepository workflowRepository;
    private final WorkflowVersionRepository versionRepository;
    private final ObjectMapper objectMapper;

    @Autowired
    private WorkflowRunner runner;

    @Autowired
    private WorkflowExecutionRecorder recorder;

    @Autowired
    public WorkflowService(WorkflowRepository workflowRepository, WorkflowVersionRepository versionRepository) {
        this.workflowRepository = workflowRepository;
        this.versionRepository = versionRepository;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.registerModule(new JavaTimeModule());
        this.objectMapper.configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false);
    }

    public List<WorkflowDTO> getAllWorkflows() {
        return workflowRepository.findAll().stream()
                .map(w -> new WorkflowDTO(w, versionRepository.countByWorkflowId(w.getId())))
                .toList();
    }

    public WorkflowDTO getWorkflowById(Long id) {
        return new WorkflowDTO(findWorkflow(id), versionRepository.countByWorkflowId(id));
    }

    /** The given version, or the current one when {@code version} is null. */
    public WorkflowVersionDTO getWorkflowVersionDetails(Long workflowId, Integer version) {
        Workflow workflow = findWorkflow(workflowId);
        WorkflowVersion workflowVersion;
        if (version == null) {
            workflowVersion = versionRepository.findByWorkflowIdAndVersion(workflowId, workflow.getCurrentVersion())
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Current workflow version not found for workflow: " + workflowId));
        } else {
            workflowVersion = versionRepository.findByWorkflowIdAndVersion(workflowId, version)
                    .orElseThrow(() -> new EntityNotFoundException(
                            "Workflow version " + version + " not found for workflow: " + workflowId));
        }
        return new WorkflowVersionDTO(workflowVersion);
    }

    public WorkflowVersionDTO getWorkflowDraft(Long workflowId) {
        Workflow workflow = findWorkflow(workflowId);
        if (workflow.getDraftVersion() == null) {
            throw new EntityNotFoundException("No draft version exists for workflow: " + workflowId);
        }
        WorkflowVersion draft = versionRepository.findByWorkflowIdAndDraftTrue(workflowId)
                .orElseThrow(() -> new EntityNotFoundException("Draft not found for workflow: " + workflowId));
        return new WorkflowVersionDTO(draft);
    }

    public List<WorkflowVersionDTO> getWorkflowVersions(Long workflowId) {
        if (!workflowRepository.existsById(workflowId)) {
            throw new EntityNotFoundException("Workflow not found with id: " + workflowId);
        }
        return versionRepository.findByWorkflowIdOrderByVersionDesc(workflowId).stream()
                .map(WorkflowVersionDTO::new)
                .toList();
    }

    @Transactional
    public WorkflowDTO createWorkflow(WorkflowRequest request) {
        if (workflowRepository.existsByName(request.getName())) {
            throw new IllegalArgumentException("A workflow with name '" + request.getName() + "' already exists");
        }

        Workflow workflow = new Workflow();
        applyMetadata(workflow, request);
        workflow.setActive(request.isActive());
        workflow.setCurrentVersion(1);
        workflow = workflowRepository.save(workflow);

        WorkflowVersion version = new WorkflowVersion();
        version.setWorkflow(workflow);
        version.setVersion(1);
        version.setDraft(false);
        version.setComment(request.getComment() != null ? request.getComment() : "Initial version");
        writeGraph(version, request);
        versionRepository.save(version);

        workflow.addVersion(version);
        workflow = workflowRepository.save(workflow);
        return new WorkflowDTO(workflow, 1);
    }

    /** Saves the request as the draft version, creating the draft when none exists. */
    @Transactional
    public WorkflowDTO updateWorkflow(Long id, WorkflowRequest request) {
        Workflow workflow = findWorkflow(id);
        if (!workflow.getName().equals(request.getName())
                && workflowRepository.existsByNameAndIdNot(request.getName(), id)) {
            throw new IllegalArgumentException("A workflow with name '" + request.getName() + "' already exists");
        }
        applyMetadata(workflow, request);

        Optional<WorkflowVersion> existingDraft = versionRepository.findByWorkflowIdAndDraftTrue(id);
        if (existingDraft.isPresent()) {
            WorkflowVersion draft = existingDraft.get();
            writeGraph(draft, request);
            draft.setComment(request.getComment());
            versionRepository.save(draft);
        } else {
            int nextVersion = workflow.getCurrentVersion() + 1;
            WorkflowVersion draft = new WorkflowVersion();
            draft.setWorkflow(workflow);
            draft.setVersion(nextVersion);
            draft.setDraft(true);
            draft.setComment(request.getComment());
            writeGraph(draft, request);
            versionRepository.save(draft);
            workflow.addVersion(draft);
            workflow.setDraftVersion(nextVersion);
        }

        workflow = workflowRepository.save(workflow);
        return new WorkflowDTO(workflow, versionRepository.countByWorkflowId(id));
    }

    @Transactional
    public WorkflowDTO publishDraft(Long id, String comment) {
        Workflow workflow = findWorkflow(id);
        if (workflow.getDraftVersion() == null) {
            throw new IllegalArgumentException("No draft exists for this workflow");
        }
        WorkflowVersion draft = versionRepository.findByWorkflowIdAndDraftTrue(id)
                .orElseThrow(() -> new EntityNotFoundException("Draft version not found for workflow: " + id));

        draft.setDraft(false);
        if (comment != null && !comment.isEmpty()) {
            draft.setComment(comment);
        }
        versionRepository.save(draft);

        workflow.setCurrentVersion(draft.getVersion());
        workflow.setDraftVersion(null);
        workflowRepository.save(workflow);
        return new WorkflowDTO(workflow, versionRepository.countByWorkflowId(id));
    }

    @Transactional
    public WorkflowDTO toggleWorkflowStatus(Long id) {
        Workflow workflow = findWorkflow(id);
        workflow.setActive(!workflow.isActive());
        workflow = workflowRepository.save(workflow);
        return new WorkflowDTO(workflow, versionRepository.countByWorkflowId(id));
    }

    @Transactional
    public void deleteWorkflow(Long id) {
        if (!workflowRepository.existsById(id)) {
            throw new EntityNotFoundException("Workflow not found with id: " + id);
        }
        workflowRepository.deleteById(id);
    }

    /** Runs the published version of the named workflow. */
    public Map<String, Object> executeWorkflowByName(String workflowName, Map<String, Object> inputData) {
        logger.info("Executing workflow by name: {}", workflowName);
        Workflow workflow = workflowRepository.findByName(workflowName)
                .orElseThrow(() -> new EntityNotFoundException("Workflow not found with name: " + workflowName));
        return runner.run(workflow.getId(), inputData, false);
    }

    public Map<String, Object> testWorkflow(Long workflowId, Map<String, Object> inputData) {
        findWorkflow(workflowId);
        return runner.run(workflowId, inputData, false);
    }

    /** Runs the draft when {@code useDraft} is set and one exists, otherwise the published version. */
    public Map<String, Object> testWorkflow(Long workflowId, Map<String, Object> inputData, boolean useDraft) {
        return runner.run(workflowId, inputData, useDraft);
    }

    public Map<String, Object> testWorkflowVersion(Long workflowId, Integer version, Map<String, Object> inputData) {
        return runner.runVersion(workflowId, version, inputData);
    }

    /** Records a continuation (approval or timer resume) in the execution history. */
    public void recordResumeExecution(Long workflowId, Integer version, Map<String, Object> engineResult,
                                      String source, String resumedFromNode, String triggeredBy) {
        recorder.recordResume(workflowId, version, engineResult, source, resumedFromNode, triggeredBy);
    }

    private Workflow findWorkflow(Long id) {
        return workflowRepository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Workflow not found with id: " + id));
    }

    private static void applyMetadata(Workflow workflow, WorkflowRequest request) {
        workflow.setName(request.getName());
        workflow.setDescription(request.getDescription());
        workflow.setEntryPoint(request.getEntryPoint());
        workflow.setExecutionKind(request.getExecutionKind() != null
                ? Workflow.ExecutionKind.valueOf(request.getExecutionKind())
                : Workflow.ExecutionKind.USER);
        workflow.setStages(request.getStages());
    }

    private void writeGraph(WorkflowVersion version, WorkflowRequest request) {
        try {
            version.setNodesData(objectMapper.writeValueAsString(request.getNodes()));
            version.setEdgesData(objectMapper.writeValueAsString(request.getEdges()));
        } catch (JsonProcessingException e) {
            logger.error("Error serializing workflow data", e);
            throw new RuntimeException("Error serializing workflow data", e);
        }
    }
}
