package ai.octryx.capisco.listmanager.model;

import jakarta.persistence.*;
import ai.octryx.capisco.tenant.Tenant;
import ai.octryx.capisco.user.User;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "listmanager_list_entries")
public class ListEntry {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "list_definition_id", nullable = false)
    private ListDefinition listDefinition;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "tenant_id", nullable = false)
    private Tenant tenant;

    @Column(name = "from_date")
    private LocalDate fromDate;

    @Column(name = "to_date")
    private LocalDate toDate;

    @Enumerated(EnumType.STRING)
    @Column(length = 50)
    private EntryStatus status = EntryStatus.ACTIVE;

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

    /**
     * How this entry got here. "Who put this value on the list" is a question somebody asks under pressure, and "a
     * person, an import or the API" is the first half of the answer.
     */
    @Enumerated(EnumType.STRING)
    @Column(name = "source", length = 32)
    private EntrySource source = EntrySource.MANUAL;

    @OneToMany(mappedBy = "entry", cascade = CascadeType.ALL, fetch = FetchType.LAZY, orphanRemoval = true)
    private List<EntryValue> values = new ArrayList<>();

    public EntrySource getSource() {
        return source;
    }

    public void setSource(EntrySource source) {
        this.source = source;
    }

    /** Where an entry came from. */
    public enum EntrySource {
        MANUAL, IMPORT, PUBLIC_API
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
    public ListEntry() {}

    public ListEntry(ListDefinition listDefinition, Tenant tenant, User createdBy) {
        this.listDefinition = listDefinition;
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

    public ListDefinition getListDefinition() {
        return listDefinition;
    }

    public void setListDefinition(ListDefinition listDefinition) {
        this.listDefinition = listDefinition;
    }

    public Tenant getTenant() {
        return tenant;
    }

    public void setTenant(Tenant tenant) {
        this.tenant = tenant;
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

    public EntryStatus getStatus() {
        return status;
    }

    public void setStatus(EntryStatus status) {
        this.status = status;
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

    public List<EntryValue> getValues() {
        return values;
    }

    public void setValues(List<EntryValue> values) {
        this.values = values;
    }

    public enum EntryStatus {
        ACTIVE, INACTIVE, EXPIRED
    }
}