package ai.octryx.capisco.listmanager.dto;

import ai.octryx.capisco.listmanager.model.ListDefinition;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;
import java.util.List;

public class ListDefinitionDTO {

    private Long id;

    @NotBlank(message = "Name is required")
    @Size(max = 255, message = "Name must not exceed 255 characters")
    private String name;
    
    @Size(max = 100, message = "Unique identifier must not exceed 100 characters")
    private String uniqueIdentifier;

    private String description;
    private Long tenantId;
    private String tenantName;
    private Long createdById;
    private String createdByName;
    private LocalDateTime createdAt;
    private Long updatedById;
    private String updatedByName;
    private LocalDateTime updatedAt;
    private ListDefinition.ListStatus status;
    private String outputTag;
    private String outputDescription;
    private ListDefinition.MatchType matchType;
    private List<ColumnDefinitionDTO> columnDefinitions;
    private Long entryCount;

    /**
     * How many columns the list has. Separate from {@code columnDefinitions} because a listing wants the number and not
     * the thirteen column definitions behind it - loading those for every row of every page is what made the table say
     * zero rather than pay for them.
     */
    private Long columnCount;

    // Constructors
    public ListDefinitionDTO() {}

    public ListDefinitionDTO(Long id, String name, String description, ListDefinition.ListStatus status) {
        this.id = id;
        this.name = name;
        this.description = description;
        this.status = status;
    }

    // Getters and Setters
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
    
    public String getUniqueIdentifier() {
        return uniqueIdentifier;
    }
    
    public void setUniqueIdentifier(String uniqueIdentifier) {
        this.uniqueIdentifier = uniqueIdentifier;
    }

    public String getDescription() {
        return description;
    }

    public void setDescription(String description) {
        this.description = description;
    }

    public Long getTenantId() {
        return tenantId;
    }

    public void setTenantId(Long tenantId) {
        this.tenantId = tenantId;
    }

    public String getTenantName() {
        return tenantName;
    }

    public void setTenantName(String tenantName) {
        this.tenantName = tenantName;
    }

    public Long getCreatedById() {
        return createdById;
    }

    public void setCreatedById(Long createdById) {
        this.createdById = createdById;
    }

    public String getCreatedByName() {
        return createdByName;
    }

    public void setCreatedByName(String createdByName) {
        this.createdByName = createdByName;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public Long getUpdatedById() {
        return updatedById;
    }

    public void setUpdatedById(Long updatedById) {
        this.updatedById = updatedById;
    }

    public String getUpdatedByName() {
        return updatedByName;
    }

    public void setUpdatedByName(String updatedByName) {
        this.updatedByName = updatedByName;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public ListDefinition.ListStatus getStatus() {
        return status;
    }

    public void setStatus(ListDefinition.ListStatus status) {
        this.status = status;
    }

    public String getOutputTag() {
        return outputTag;
    }

    public void setOutputTag(String outputTag) {
        this.outputTag = outputTag;
    }

    public String getOutputDescription() {
        return outputDescription;
    }

    public void setOutputDescription(String outputDescription) {
        this.outputDescription = outputDescription;
    }

    public ListDefinition.MatchType getMatchType() {
        return matchType;
    }

    public void setMatchType(ListDefinition.MatchType matchType) {
        this.matchType = matchType;
    }

    public List<ColumnDefinitionDTO> getColumnDefinitions() {
        return columnDefinitions;
    }

    public void setColumnDefinitions(List<ColumnDefinitionDTO> columnDefinitions) {
        this.columnDefinitions = columnDefinitions;
    }

    public Long getColumnCount() {
        return columnCount;
    }

    public void setColumnCount(Long columnCount) {
        this.columnCount = columnCount;
    }

    public Long getEntryCount() {
        return entryCount;
    }

    public void setEntryCount(Long entryCount) {
        this.entryCount = entryCount;
    }
}