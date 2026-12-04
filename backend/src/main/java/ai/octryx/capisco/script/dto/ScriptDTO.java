package ai.octryx.capisco.script.dto;

import ai.octryx.capisco.script.model.Script;
import java.time.LocalDateTime;

public class ScriptDTO {
    private Long id;
    private String name;
    private String description;
    private Long folderId;
    private String language;
    private String category;
    /** Filled from the script's version, not stored on the script itself. */
    private String content;
    private Integer currentVersion;
    private Integer draftVersion;
    private Integer activeVersion;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String createdBy;
    private String updatedBy;

    public ScriptDTO(Script script) {
        this.id = script.getId();
        this.name = script.getName();
        this.description = script.getDescription();
        this.folderId = script.getFolderId();
        this.language = script.getLanguage();
        this.category = script.getCategory();
        this.currentVersion = script.getCurrentVersion();
        this.draftVersion = script.getDraftVersion();
        this.activeVersion = script.getActiveVersion();
        this.createdAt = script.getCreatedAt();
        this.updatedAt = script.getUpdatedAt();
        this.createdBy = script.getCreatedBy();
        this.updatedBy = script.getUpdatedBy();
    }

    public ScriptDTO() {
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

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Long getFolderId() {
        return folderId;
    }

    public void setFolderId(Long folderId) {
        this.folderId = folderId;
    }

    public String getLanguage() {
        return language;
    }

    public void setLanguage(String language) {
        this.language = language;
    }

    public String getCategory() {
        return category;
    }

    public void setCategory(String category) {
        this.category = category;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public Integer getCurrentVersion() {
        return currentVersion;
    }

    public void setCurrentVersion(Integer currentVersion) {
        this.currentVersion = currentVersion;
    }

    public Integer getDraftVersion() {
        return draftVersion;
    }

    public void setDraftVersion(Integer draftVersion) {
        this.draftVersion = draftVersion;
    }

    public Integer getActiveVersion() {
        return activeVersion;
    }

    public void setActiveVersion(Integer activeVersion) {
        this.activeVersion = activeVersion;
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

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }

    public String getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(String updatedBy) {
        this.updatedBy = updatedBy;
    }
}
