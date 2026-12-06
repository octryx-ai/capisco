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
import ai.octryx.capisco.workspace.ownership.OwnedKind;
import ai.octryx.capisco.workspace.ownership.OwnedListing;
import ai.octryx.capisco.workspace.ownership.OwnedObjectGuard;
import ai.octryx.capisco.workspace.ownership.ReferenceScanner;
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

    /** Workspace rules; absent only in tests that build the service by hand. */
    private OwnedObjectGuard guard;
    private OwnedListing listing;

    @Autowired(required = false)
    public void setListing(OwnedListing listing) {
        this.listing = listing;
    }

    @Autowired(required = false)
    public void setGuard(OwnedObjectGuard guard) {
        this.guard = guard;
    }

    @Autowired
    public WorkflowService(WorkflowRepository workflowRepository, WorkflowVersionRepository versionRepository) {
        this.workflowRepository = workflowRepository;
        this.versionRepository = versionRepository;
        this.objectMapper = new ObjectMapper();
        this.objectMapper.registerModule(new JavaTimeModule());
        this.objectMapper.configure(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS, false);
    }

    public List<WorkflowDTO> getAllWorkflows() {
        return getAllWorkflows(null);
    }

    /** Workflows one workspace may use (all for an administrator without a workspace), with their assignments. */
    public List<WorkflowDTO> getAllWorkflows(Long workspaceId) {
        List<Workflow> all = workflowRepository.findAll();
        if (listing == null) return all.stream().map(w -> new WorkflowDTO(w, versionRepository.countByWorkflowId(w.getId()))).toList();
        Map<String, List<Long>> assigned = listing.assignments(OwnedKind.WORKFLOW);
        return listing.filter(OwnedKind.WORKFLOW, all, Workflow::getId, Workflow::getWorkspaceId, workspaceId).stream()
                .map(w -> {
                    WorkflowDTO dto = new WorkflowDTO(w, versionRepository.countByWorkflowId(w.getId()));
                    dto.setAssignedWorkspaceIds(assigned.getOrDefault(String.valueOf(w.getId()), List.of()));
                    return dto;
                })
                .toList();
    }

    public WorkflowDTO getWorkflowById(Long id) {
        Workflow workflow = findWorkflow(id);
        if (guard != null) guard.checkRead(OwnedKind.WORKFLOW, id, workflow.getWorkspaceId());
        WorkflowDTO dto = new WorkflowDTO(workflow, versionRepository.countByWorkflowId(id));
        if (listing != null)
            dto.setAssignedWorkspaceIds(listing.assignments(OwnedKind.WORKFLOW).getOrDefault(String.valueOf(id), List.of()));
        return dto;
    }

    /** The workflow as a run sees it, without the builder read check (runs have their own rules). */
    public WorkflowDTO runtimeView(Long id) {
        return new WorkflowDTO(findWorkflow(id), versionRepository.countByWorkflowId(id));
    }

    /** Refuses a test run or edit by someone who does not build in the workflow's workspace. */
    public void requireBuildAccess(Long id) {
        if (guard == null) return;
        Workflow workflow = findWorkflow(id);
        guard.checkChange(workflow.getWorkspaceId(), "workflow \"" + workflow.getName() + "\"");
    }

    /** The given version, or the current one when {@code version} is null. */
    public WorkflowVersionDTO getWorkflowVersionDetails(Long workflowId, Integer version) {
        Workflow workflow = findWorkflow(workflowId);
        if (guard != null) guard.checkRead(OwnedKind.WORKFLOW, workflowId, workflow.getWorkspaceId());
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
        if (guard != null) guard.checkRead(OwnedKind.WORKFLOW, workflowId, workflow.getWorkspaceId());
        if (workflow.getDraftVersion() == null) {
            throw new EntityNotFoundException("No draft version exists for workflow: " + workflowId);
        }
        WorkflowVersion draft = versionRepository.findByWorkflowIdAndDraftTrue(workflowId)
                .orElseThrow(() -> new EntityNotFoundException("Draft not found for workflow: " + workflowId));
        return new WorkflowVersionDTO(draft);
    }

    public List<WorkflowVersionDTO> getWorkflowVersions(Long workflowId) {
        Workflow workflow = findWorkflow(workflowId);
        if (guard != null) guard.checkRead(OwnedKind.WORKFLOW, workflowId, workflow.getWorkspaceId());
        return versionRepository.findByWorkflowIdOrderByVersionDesc(workflowId).stream()
                .map(WorkflowVersionDTO::new)
                .toList();
    }

    @Transactional
    public WorkflowDTO createWorkflow(WorkflowRequest request) {
        Long owner = null;
        if (guard != null) {
            owner = guard.ownerForNew(OwnedKind.WORKFLOW, request.getName(), request.getWorkspaceId(),
                    Boolean.TRUE.equals(request.getGlobal()), references(request));
        } else if (workflowRepository.existsByName(request.getName())) {
            throw new IllegalArgumentException("A workflow with name '" + request.getName() + "' already exists");
        }

        Workflow workflow = new Workflow();
        workflow.setWorkspaceId(owner);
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
        if (guard != null) {
            guard.checkUpdate(OwnedKind.WORKFLOW, id, workflow.getWorkspaceId(), request.getName(), references(request));
        } else if (!workflow.getName().equals(request.getName())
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
        if (guard != null) guard.checkChange(workflow.getWorkspaceId(), "workflow \"" + workflow.getName() + "\"");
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
        if (guard != null) guard.checkChange(workflow.getWorkspaceId(), "workflow \"" + workflow.getName() + "\"");
        workflow.setActive(!workflow.isActive());
        workflow = workflowRepository.save(workflow);
        return new WorkflowDTO(workflow, versionRepository.countByWorkflowId(id));
    }

    @Transactional
    public void deleteWorkflow(Long id) {
        Workflow workflow = findWorkflow(id);
        if (guard != null) guard.checkDelete(OwnedKind.WORKFLOW, id, workflow.getWorkspaceId(), workflow.getName());
        workflowRepository.deleteById(id);
    }

    /** Runs the published version of the named workflow; a name several workspaces use is refused as ambiguous. */
    public Map<String, Object> executeWorkflowByName(String workflowName, Map<String, Object> inputData) {
        logger.info("Executing workflow by name: {}", workflowName);
        List<Workflow> named = workflowRepository.findAllByName(workflowName);
        if (named.isEmpty()) throw new EntityNotFoundException("Workflow not found with name: " + workflowName);
        if (named.size() > 1) throw new IllegalArgumentException("Several workflows are called '" + workflowName
                + "'; start it from a page so its workspace decides");
        return runner.run(named.get(0).getId(), inputData, false);
    }

    /** Runs the published version of a workflow already resolved and checked by the caller. */
    public Map<String, Object> executePublished(Long workflowId, Map<String, Object> inputData) {
        return runner.run(workflowId, inputData, false);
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

    private java.util.Set<ReferenceScanner.Reference> references(WorkflowRequest request) {
        try {
            return ReferenceScanner.inGraph(objectMapper.writeValueAsString(request.getNodes()));
        } catch (JsonProcessingException e) {
            throw new IllegalArgumentException("The workflow graph could not be read");
        }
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
