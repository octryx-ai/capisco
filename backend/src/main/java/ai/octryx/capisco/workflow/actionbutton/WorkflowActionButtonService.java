package ai.octryx.capisco.workflow.actionbutton;

import ai.octryx.capisco.workflow.service.ClientRunInput;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.workflow.service.WorkflowService;
import jakarta.persistence.EntityNotFoundException;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.HashMap;
import java.util.List;
import java.util.Map;

/**
 * Manages workflow action buttons and executes the bound workflow when a button
 * is triggered. The button's input template provides default input values which
 * are merged with (and overridden by) the user-provided input.
 */
@Service
public class WorkflowActionButtonService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowActionButtonService.class);

    private final WorkflowActionButtonRepository repository;
    private final WorkflowService workflowService;
    private final ObjectMapper objectMapper;

    public WorkflowActionButtonService(WorkflowActionButtonRepository repository,
                                       WorkflowService workflowService,
                                       ObjectMapper objectMapper) {
        this.repository = repository;
        this.workflowService = workflowService;
        this.objectMapper = objectMapper;
    }

    public List<WorkflowActionButton> getAll() {
        return repository.findAllByOrderByLabelAsc();
    }

    /** Buttons the given user may see and execute (enabled + role check). */
    public List<WorkflowActionButton> getAvailableFor(List<String> userRoles) {
        return repository.findByEnabledTrueOrderByLabelAsc().stream()
                .filter(button -> isAllowed(button, userRoles))
                .toList();
    }

    public WorkflowActionButton getById(Long id) {
        return repository.findById(id)
                .orElseThrow(() -> new EntityNotFoundException("Action button not found: " + id));
    }

    @Transactional
    public WorkflowActionButton create(WorkflowActionButton button, String createdBy) {
        if (repository.existsByName(button.getName())) {
            throw new IllegalArgumentException("An action button with name '" + button.getName() + "' already exists");
        }
        validate(button);
        button.setId(null);
        button.setCreatedBy(createdBy);
        button.setExecutionCount(0);
        button.setLastExecutedAt(null);
        return repository.save(button);
    }

    @Transactional
    public WorkflowActionButton update(Long id, WorkflowActionButton changes) {
        WorkflowActionButton existing = getById(id);
        if (!existing.getName().equals(changes.getName()) && repository.existsByName(changes.getName())) {
            throw new IllegalArgumentException("An action button with name '" + changes.getName() + "' already exists");
        }
        validate(changes);
        existing.setName(changes.getName());
        existing.setLabel(changes.getLabel());
        existing.setDescription(changes.getDescription());
        existing.setIcon(changes.getIcon());
        existing.setColor(changes.getColor());
        existing.setWorkflowId(changes.getWorkflowId());
        existing.setExecuteDraft(changes.isExecuteDraft());
        existing.setInputTemplate(changes.getInputTemplate());
        existing.setAllowedRoles(changes.getAllowedRoles());
        existing.setEnabled(changes.isEnabled());
        existing.setRequiresConfirmation(changes.isRequiresConfirmation());
        return repository.save(existing);
    }

    @Transactional
    public void delete(Long id) {
        if (!repository.existsById(id)) {
            throw new EntityNotFoundException("Action button not found: " + id);
        }
        repository.deleteById(id);
    }

    /**
     * Execute the workflow bound to the button. User input overrides the template defaults.
     */
    @Transactional
    public Map<String, Object> execute(Long id, Map<String, Object> userInput,
                                       String username, List<String> userRoles) {
        WorkflowActionButton button = getById(id);
        if (!button.isEnabled()) {
            throw new IllegalStateException("Action button '" + button.getLabel() + "' is disabled");
        }
        if (!isAllowed(button, userRoles)) {
            throw new SecurityException("You are not allowed to execute this action");
        }

        Map<String, Object> input = new HashMap<>(parseTemplate(button.getInputTemplate()));
        if (userInput != null) {
            input.putAll(ClientRunInput.withoutControlKeys(userInput));
        }
        input.put("_actionButton", button.getName());
        input.put("_triggeredBy", username);

        logger.info("Action button '{}' triggered by {} -> workflow {} (draft={})",
                button.getName(), username, button.getWorkflowId(), button.isExecuteDraft());

        Map<String, Object> result = workflowService.testWorkflow(
                button.getWorkflowId(), input, button.isExecuteDraft());

        button.setExecutionCount(button.getExecutionCount() + 1);
        button.setLastExecutedAt(LocalDateTime.now());
        repository.save(button);

        return result;
    }

    /** The parsed input template (form definition + defaults) for the execute dialog. */
    public Map<String, Object> parseTemplate(String inputTemplate) {
        if (inputTemplate == null || inputTemplate.isBlank()) {
            return Map.of();
        }
        try {
            return objectMapper.readValue(inputTemplate, new TypeReference<Map<String, Object>>() {});
        } catch (Exception e) {
            logger.warn("Invalid input template, ignoring: {}", e.getMessage());
            return Map.of();
        }
    }

    private boolean isAllowed(WorkflowActionButton button, List<String> userRoles) {
        if (button.getAllowedRoles() == null || button.getAllowedRoles().isBlank()) {
            return true;
        }
        try {
            List<String> allowed = objectMapper.readValue(button.getAllowedRoles(), new TypeReference<List<String>>() {});
            if (allowed.isEmpty()) {
                return true;
            }
            return userRoles != null && userRoles.stream().anyMatch(allowed::contains);
        } catch (Exception e) {
            logger.warn("Invalid allowedRoles on button {}: {}", button.getName(), e.getMessage());
            return false;
        }
    }

    private void validate(WorkflowActionButton button) {
        if (button.getWorkflowId() == null) {
            throw new IllegalArgumentException("A workflow must be selected for the action button");
        }
        // Fail fast on invalid JSON so buttons never break at execution time
        if (button.getInputTemplate() != null && !button.getInputTemplate().isBlank()) {
            try {
                objectMapper.readValue(button.getInputTemplate(), new TypeReference<Map<String, Object>>() {});
            } catch (Exception e) {
                throw new IllegalArgumentException("Input template must be a valid JSON object: " + e.getMessage());
            }
        }
        if (button.getAllowedRoles() != null && !button.getAllowedRoles().isBlank()) {
            try {
                objectMapper.readValue(button.getAllowedRoles(), new TypeReference<List<String>>() {});
            } catch (Exception e) {
                throw new IllegalArgumentException("Allowed roles must be a valid JSON array: " + e.getMessage());
            }
        }
    }
}
