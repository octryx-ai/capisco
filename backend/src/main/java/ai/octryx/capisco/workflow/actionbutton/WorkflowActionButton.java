package ai.octryx.capisco.workflow.actionbutton;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;

import java.time.LocalDateTime;

/**
 * A user-defined action button that triggers a workflow execution.
 * Buttons are shown to users (filtered by role); clicking one executes the
 * bound workflow with the configured input template merged with user input.
 */
@Entity
@Table(name = "workflow_action_buttons")
public class WorkflowActionButton {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    /** Unique technical name. */
    @NotBlank
    @Column(nullable = false, unique = true, length = 100)
    private String name;

    /** Button label shown to the user. */
    @NotBlank
    @Column(nullable = false, length = 150)
    private String label;

    @Column(length = 500)
    private String description;

    /** Lucide icon name (frontend resolves it; falls back to a default icon). */
    @Column(length = 50)
    private String icon;

    /** Accent color, e.g. "blue", "green", "red" (frontend maps to styles). */
    @Column(length = 30)
    private String color;

    /** The workflow executed by this button. */
    @NotNull
    @Column(name = "workflow_id", nullable = false)
    private Long workflowId;

    /** Execute the draft version instead of the published one (for testing). */
    @Column(name = "execute_draft", nullable = false)
    private boolean executeDraft = false;

    /**
     * JSON object with the workflow input. Values are defaults; the execute dialog
     * renders one field per key so the user can adjust them before running.
     */
    @Column(name = "input_template", columnDefinition = "TEXT")
    private String inputTemplate;

    /** JSON array of roles allowed to see/execute the button; empty/null = all users. */
    @Column(name = "allowed_roles", columnDefinition = "TEXT")
    private String allowedRoles;

    @Column(nullable = false)
    private boolean enabled = true;

    /** Ask the user to confirm before executing. */
    @Column(name = "requires_confirmation", nullable = false)
    private boolean requiresConfirmation = false;

    @Column(name = "execution_count", nullable = false)
    private long executionCount = 0;

    @Column(name = "last_executed_at")
    private LocalDateTime lastExecutedAt;

    @Column(name = "created_by", length = 100)
    private String createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @PrePersist
    void onCreate() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }

        createdAt = LocalDateTime.now();
        updatedAt = createdAt;
    }

    @PreUpdate
    void onUpdate() {
        updatedAt = LocalDateTime.now();
    }


    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getLabel() {
        return label;
    }

    public void setLabel(String label) {
        this.label = label;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public String getIcon() {
        return icon;
    }

    public void setIcon(String icon) {
        this.icon = icon;
    }

    public String getColor() {
        return color;
    }

    public void setColor(String color) {
        this.color = color;
    }

    public Long getWorkflowId() {
        return workflowId;
    }

    public void setWorkflowId(Long workflowId) {
        this.workflowId = workflowId;
    }

    public boolean isExecuteDraft() {
        return executeDraft;
    }

    public void setExecuteDraft(boolean executeDraft) {
        this.executeDraft = executeDraft;
    }

    public String getInputTemplate() {
        return inputTemplate;
    }

    public void setInputTemplate(String inputTemplate) {
        this.inputTemplate = inputTemplate;
    }

    public String getAllowedRoles() {
        return allowedRoles;
    }

    public void setAllowedRoles(String allowedRoles) {
        this.allowedRoles = allowedRoles;
    }

    public boolean isEnabled() {
        return enabled;
    }

    public void setEnabled(boolean enabled) {
        this.enabled = enabled;
    }

    public boolean isRequiresConfirmation() {
        return requiresConfirmation;
    }

    public void setRequiresConfirmation(boolean requiresConfirmation) {
        this.requiresConfirmation = requiresConfirmation;
    }

    public long getExecutionCount() {
        return executionCount;
    }

    public void setExecutionCount(long executionCount) {
        this.executionCount = executionCount;
    }

    public LocalDateTime getLastExecutedAt() {
        return lastExecutedAt;
    }

    public void setLastExecutedAt(LocalDateTime lastExecutedAt) {
        this.lastExecutedAt = lastExecutedAt;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    /**
     * Stable identifier across environments - see AppBuilderPage.uuid.
     * The numeric id differs per environment and is no use for comparison.
     */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }
}
