package ai.octryx.capisco.listmanager.model;

import jakarta.persistence.*;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Size;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.user.User;

import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "listmanager_list_definitions")
public class ListDefinition {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @NotBlank
    @Size(max = 255)
    @Column(nullable = false)
    private String name;
    
    @Size(max = 100)
    @Column(name = "unique_identifier", unique = true, length = 100)
    private String uniqueIdentifier;

    @Column(columnDefinition = "TEXT")
    private String description;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id")
    private Tenant tenant;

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

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private ListStatus status = ListStatus.ACTIVE;

    @Column(name = "output_tag", length = 255)
    private String outputTag;

    @Column(name = "output_description", columnDefinition = "TEXT")
    private String outputDescription;

    @Enumerated(EnumType.STRING)
    @Column(name = "match_type", length = 50)
    private MatchType matchType = MatchType.ANY;

    /**
     * Whether the same entry may be added twice. A list with a value on it twice does not hold it twice as strongly; it
     * is one decision recorded two ways, and the second one is what somebody keeps after removing the first, believing
     * the value is gone.
     */
    @Column(name = "duplicate_check_enabled")
    private Boolean duplicateCheckEnabled = false;

    /** Whether an entry has to say from when it applies. */
    @Column(name = "valid_from_mandatory")
    private Boolean validFromMandatory = false;

    /**
     * Whether an entry has to say until when it applies.
     *
     * <p>The setting that stops a list growing forever: a block with no end is
     * a block nobody ever revisits.
     */
    @Column(name = "valid_until_mandatory")
    private Boolean validUntilMandatory = false;

    /** Whether entries belong to individual tenants rather than to everybody. */
    @Column(name = "tenant_specific")
    private Boolean tenantSpecific = true;

    @OneToMany(mappedBy = "listDefinition", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<ColumnDefinition> columnDefinitions = new ArrayList<>();

    @OneToMany(mappedBy = "listDefinition", cascade = CascadeType.ALL, fetch = FetchType.LAZY)
    private List<ListEntry> entries = new ArrayList<>();

    public Boolean getDuplicateCheckEnabled() {
        return duplicateCheckEnabled;
    }

    public void setDuplicateCheckEnabled(Boolean duplicateCheckEnabled) {
        this.duplicateCheckEnabled = duplicateCheckEnabled;
    }

    public Boolean getValidFromMandatory() {
        return validFromMandatory;
    }

    public void setValidFromMandatory(Boolean validFromMandatory) {
        this.validFromMandatory = validFromMandatory;
    }

    public Boolean getValidUntilMandatory() {
        return validUntilMandatory;
    }

    public void setValidUntilMandatory(Boolean validUntilMandatory) {
        this.validUntilMandatory = validUntilMandatory;
    }

    public Boolean getTenantSpecific() {
        return tenantSpecific;
    }

    public void setTenantSpecific(Boolean tenantSpecific) {
        this.tenantSpecific = tenantSpecific;
    }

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
    public ListDefinition() {}

    public ListDefinition(String name, String description, Tenant tenant, User createdBy) {
        this.name = name;
        this.description = description;
        this.tenant = tenant;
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

    public Tenant getTenant() {
        return tenant;
    }

    public void setTenant(Tenant tenant) {
        this.tenant = tenant;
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

    public ListStatus getStatus() {
        return status;
    }

    public void setStatus(ListStatus status) {
        this.status = status;
    }

    public List<ColumnDefinition> getColumnDefinitions() {
        return columnDefinitions;
    }

    public void setColumnDefinitions(List<ColumnDefinition> columnDefinitions) {
        this.columnDefinitions = columnDefinitions;
    }

    public List<ListEntry> getEntries() {
        return entries;
    }

    public void setEntries(List<ListEntry> entries) {
        this.entries = entries;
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

    public MatchType getMatchType() {
        return matchType;
    }

    public void setMatchType(MatchType matchType) {
        this.matchType = matchType;
    }

    public enum ListStatus {
        ACTIVE, INACTIVE, ARCHIVED
    }

    public enum MatchType {
        ANY, ALL, EXACT
    }
}