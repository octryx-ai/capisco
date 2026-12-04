package ai.octryx.capisco.listmanager.dto;

import ai.octryx.capisco.listmanager.model.ListEntry;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.Map;

public class ListEntryDTO {

    private Long id;
    private Long listDefinitionId;
    private String listDefinitionName;
    private Long tenantId;
    private String tenantName;
    private LocalDate fromDate;
    private LocalDate toDate;
    private ListEntry.EntryStatus status;
    private Long createdById;
    private String createdByName;
    private LocalDateTime createdAt;
    private Long updatedById;
    private String updatedByName;
    private LocalDateTime updatedAt;
    private Map<String, String> values; // columnName -> value mapping

    // Constructors
    public ListEntryDTO() {}

    public ListEntryDTO(Long id, Long listDefinitionId, String listDefinitionName, 
                       Long tenantId, String tenantName, ListEntry.EntryStatus status) {
        this.id = id;
        this.listDefinitionId = listDefinitionId;
        this.listDefinitionName = listDefinitionName;
        this.tenantId = tenantId;
        this.tenantName = tenantName;
        this.status = status;
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public Long getListDefinitionId() {
        return listDefinitionId;
    }

    public void setListDefinitionId(Long listDefinitionId) {
        this.listDefinitionId = listDefinitionId;
    }

    public String getListDefinitionName() {
        return listDefinitionName;
    }

    public void setListDefinitionName(String listDefinitionName) {
        this.listDefinitionName = listDefinitionName;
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

    public LocalDate getFromDate() {
        return fromDate;
    }

    public void setFromDate(LocalDate fromDate) {
        this.fromDate = fromDate;
    }

    public LocalDate getToDate() {
        return toDate;
    }

    public void setToDate(LocalDate toDate) {
        this.toDate = toDate;
    }

    public ListEntry.EntryStatus getStatus() {
        return status;
    }

    public void setStatus(ListEntry.EntryStatus status) {
        this.status = status;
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

    public Map<String, String> getValues() {
        return values;
    }

    public void setValues(Map<String, String> values) {
        this.values = values;
    }
}