package ai.octryx.capisco.listmanager.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ai.octryx.capisco.appbuilder.model.MappingList;
import ai.octryx.capisco.user.User;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "listmanager_column_definitions")
public class ColumnDefinition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "list_definition_id", nullable = false)
    private ListDefinition listDefinition;

    @NotBlank
    @Size(max = 100)
    @Column(name = "column_name", nullable = false)
    private String columnName;

    @Enumerated(EnumType.STRING)
    @Column(name = "column_type", length = 50, nullable = false)
    private ColumnType columnType;

    @Column(name = "column_size")
    private Integer columnSize;

    @Column(name = "is_required")
    private Boolean isRequired = false;

    @Column(name = "default_value", columnDefinition = "TEXT")
    private String defaultValue;

    @Column(name = "display_order")
    private Integer displayOrder;

    @Column(name = "is_searchable")
    private Boolean isSearchable = true;

    @Column(name = "validation_regex", columnDefinition = "TEXT")
    private String validationRegex;

    @Column(name = "validation_message", columnDefinition = "TEXT")
    private String validationMessage;

    @Column(name = "mapping_field", length = 255)
    private String mappingField;

    @Column(name = "mapping_description", columnDefinition = "TEXT")
    private String mappingDescription;

    /**
     * Whether the real-time evaluation looks this column up or reads it out. This is not decoration: a list matches on
     * its CONDITION columns and returns its ENRICHMENT ones.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "io_type", length = 32)
    private IoType ioType = IoType.CONDITION;

    /**
     * The vocabulary this column's values come from, if any. A country code is not free text - it is one of a fixed set
     * of codes with a display value.
     */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "mapping_list_id")
    private MappingList vocabulary;

    /** Which of the vocabulary's codes the stored value is: CODE1..CODE3. A country is 250, FR and FRA at once. */
    @Column(name = "reference_mapping", length = 16)
    private String referenceMapping;

    public IoType getIoType() {
        return ioType;
    }

    public void setIoType(IoType ioType) {
        this.ioType = ioType;
    }

    public MappingList getVocabulary() {
        return vocabulary;
    }

    public void setVocabulary(MappingList vocabulary) {
        this.vocabulary = vocabulary;
    }

    public String getReferenceMapping() {
        return referenceMapping;
    }

    public void setReferenceMapping(String referenceMapping) {
        this.referenceMapping = referenceMapping;
    }

    /** What a column is for. */
    public enum IoType {
        /** Matched against. */
        CONDITION,
        /** Returned when something matched. */
        ENRICHMENT
    }

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "created_by")
    private User createdBy;

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "updated_by")
    private User updatedBy;

    @Column(name = "updated_at")
    private LocalDateTime updatedAt;

    @OneToMany(mappedBy = "columnDefinition", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<EntryValue> entryValues = new ArrayList<>();

    @PrePersist
    protected void onCreate() {
        createdAt = LocalDateTime.now();
        updatedAt = LocalDateTime.now();
    }

    @PreUpdate
    protected void onUpdate() {
        updatedAt = LocalDateTime.now();
    }

    // Constructors
    public ColumnDefinition() {}

    public ColumnDefinition(ListDefinition listDefinition, String columnName, ColumnType columnType, User createdBy) {
        this.listDefinition = listDefinition;
        this.columnName = columnName;
        this.columnType = columnType;
        this.createdBy = createdBy;
        this.updatedBy = createdBy;
    }

    // Getters and Setters
    public Long getId() {
        return id;
    }

    public void setId(Long id) {
        this.id = id;
    }

    public ListDefinition getListDefinition() {
        return listDefinition;
    }

    public void setListDefinition(ListDefinition listDefinition) {
        this.listDefinition = listDefinition;
    }

    public String getColumnName() {
        return columnName;
    }

    public void setColumnName(String columnName) {
        this.columnName = columnName;
    }

    public ColumnType getColumnType() {
        return columnType;
    }

    public void setColumnType(ColumnType columnType) {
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

    public String getMappingDescription() {
        return mappingDescription;
    }

    public void setMappingDescription(String mappingDescription) {
        this.mappingDescription = mappingDescription;
    }

    public User getCreatedBy() {
        return createdBy;
    }

    public void setCreatedBy(User createdBy) {
        this.createdBy = createdBy;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }

    public User getUpdatedBy() {
        return updatedBy;
    }

    public void setUpdatedBy(User updatedBy) {
        this.updatedBy = updatedBy;
    }

    public LocalDateTime getUpdatedAt() {
        return updatedAt;
    }

    public void setUpdatedAt(LocalDateTime updatedAt) {
        this.updatedAt = updatedAt;
    }

    public List<EntryValue> getEntryValues() {
        return entryValues;
    }

    public void setEntryValues(List<EntryValue> entryValues) {
        this.entryValues = entryValues;
    }

    public enum ColumnType {
        VARCHAR, INTEGER, DECIMAL, DATE, BOOLEAN, TEXT
    }
}