package ai.octryx.capisco.listmanager.dto;

import ai.octryx.capisco.listmanager.model.ColumnDefinition;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import jakarta.validation.constraints.Size;

import java.time.LocalDateTime;

public class ColumnDefinitionDTO {

    private Long id;
    private Long listDefinitionId;

    @NotBlank(message = "Column name is required")
    @Size(max = 100, message = "Column name must not exceed 100 characters")
    private String columnName;

    @NotNull(message = "Column type is required")
    private ColumnDefinition.ColumnType columnType;

    private Integer columnSize;
    private Boolean isRequired = false;
    private String defaultValue;
    private Integer displayOrder;
    private Boolean isSearchable = true;
    private String validationRegex;
    private String validationMessage;
    private String mappingField;
    private String mappingDescription;

    /** Whether the evaluation looks this column up (CONDITION) or reads it out (ENRICHMENT). */
    private ColumnDefinition.IoType ioType;

    /**
     * The vocabulary the column's values come from, by name and by id. Flattened to two fields rather than nesting the
     * whole mapping list: a country vocabulary carries 251 items and no screen listing columns wants them, but every
     * screen wants to say where the values come from.
     */
    private Long vocabularyId;
    private String vocabularyName;

    /** Which of the vocabulary's codes this column stores: CODE1..CODE3. */
    private String referenceMapping;
    private Long createdById;
    private String createdByName;
    private LocalDateTime createdAt;
    private Long updatedById;
    private String updatedByName;
    private LocalDateTime updatedAt;

    // Constructors
    public ColumnDefinitionDTO() {}

    public ColumnDefinitionDTO(Long id, String columnName, ColumnDefinition.ColumnType columnType) {
        this.id = id;
        this.columnName = columnName;
        this.columnType = columnType;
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

    public String getColumnName() {
        return columnName;
    }

    public void setColumnName(String columnName) {
        this.columnName = columnName;
    }

    public ColumnDefinition.ColumnType getColumnType() {
        return columnType;
    }

    public void setColumnType(ColumnDefinition.ColumnType columnType) {
        this.columnType = columnType;
    }

    public Integer getColumnSize() {
        return columnSize;
    }

    public void setColumnSize(Integer columnSize) {
        this.columnSize = columnSize;
    }

    public Boolean getIsRequired() {
        return isRequired;
    }

    public void setIsRequired(Boolean isRequired) {
        this.isRequired = isRequired;
    }

    public String getDefaultValue() {
        return defaultValue;
    }

    public void setDefaultValue(String defaultValue) {
        this.defaultValue = defaultValue;
    }

    public Integer getDisplayOrder() {
        return displayOrder;
    }

    public void setDisplayOrder(Integer displayOrder) {
        this.displayOrder = displayOrder;
    }

    public Boolean getIsSearchable() {
        return isSearchable;
    }

    public void setIsSearchable(Boolean isSearchable) {
        this.isSearchable = isSearchable;
    }

    public String getValidationRegex() {
        return validationRegex;
    }

    public void setValidationRegex(String validationRegex) {
        this.validationRegex = validationRegex;
    }

    public String getValidationMessage() {
        return validationMessage;
    }

    public void setValidationMessage(String validationMessage) {
        this.validationMessage = validationMessage;
    }

    public String getMappingField() {
        return mappingField;
    }

    public void setMappingField(String mappingField) {
        this.mappingField = mappingField;
    }

    public ColumnDefinition.IoType getIoType() {
        return ioType;
    }

    public void setIoType(ColumnDefinition.IoType ioType) {
        this.ioType = ioType;
    }

    public Long getVocabularyId() {
        return vocabularyId;
    }

    public void setVocabularyId(Long vocabularyId) {
        this.vocabularyId = vocabularyId;
    }

    public String getVocabularyName() {
        return vocabularyName;
    }

    public void setVocabularyName(String vocabularyName) {
        this.vocabularyName = vocabularyName;
    }

    public String getReferenceMapping() {
        return referenceMapping;
    }

    public void setReferenceMapping(String referenceMapping) {
        this.referenceMapping = referenceMapping;
    }

    public String getMappingDescription() {
        return mappingDescription;
    }

    public void setMappingDescription(String mappingDescription) {
        this.mappingDescription = mappingDescription;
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
}