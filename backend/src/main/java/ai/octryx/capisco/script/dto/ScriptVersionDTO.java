package ai.octryx.capisco.script.dto;

import ai.octryx.capisco.script.model.ScriptVersion;
import java.time.LocalDateTime;

public class ScriptVersionDTO {
    private Long id;
    private Long scriptId;
    private Integer versionNumber;
    private String content;
    private String comment;
    private boolean draft;
    private boolean active;
    private LocalDateTime createdAt;
    private String createdBy;

    public ScriptVersionDTO(ScriptVersion version) {
        this.id = version.getId();
        this.scriptId = version.getScriptId();
        this.versionNumber = version.getVersionNumber();
        this.content = version.getContent();
        this.comment = version.getComment();
        this.draft = version.isDraft();
        this.active = version.isActive();
        this.createdAt = version.getCreatedAt();
        this.createdBy = version.getCreatedBy();
    }

    public ScriptVersionDTO() {
    }

    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getScriptId() {
        return scriptId;
    }

    public void setScriptId(Long scriptId) {
        this.scriptId = scriptId;
    }

    public Integer getVersionNumber() {
        return versionNumber;
    }

    public void setVersionNumber(Integer versionNumber) {
        this.versionNumber = versionNumber;
    }

    public String getContent() {
        return content;
    }

    public void setContent(String content) {
        this.content = content;
    }

    public String getComment() {
        return comment;
    }

    public void setComment(String comment) {
        this.comment = comment;
    }

    public boolean isDraft() {
        return draft;
    }

    public void setDraft(boolean draft) {
        this.draft = draft;
    }

    public boolean isActive() {
        return active;
    }

    public void setActive(boolean active) {
        this.active = active;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public String getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(String createdBy) {
        this.createdBy = createdBy;
    }
}
