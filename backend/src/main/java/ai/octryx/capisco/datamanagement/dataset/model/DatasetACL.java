package ai.octryx.capisco.datamanagement.dataset.model;

import ai.octryx.capisco.group.Group;
import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "dataset_acl", 
       uniqueConstraints = @UniqueConstraint(columnNames = {"dataset_id", "group_id"}))
public class DatasetACL {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "dataset_id", nullable = false)
    private Dataset dataset;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id", nullable = false)
    private Group group;

    @Column(name = "access_type")
    @Enumerated(EnumType.STRING)
    private AccessType accessType = AccessType.READ;

    @Column(updatable = false)
    private LocalDateTime createdAt;

    private LocalDateTime updatedAt;

    public enum AccessType {
        READ,
        READ_WRITE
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
    public DatasetACL() {}

    public DatasetACL(Dataset dataset, Group group, AccessType accessType) {
        this.dataset = dataset;
        this.group = group;
        this.accessType = accessType;
    }

    // Getters and Setters
    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Dataset getDataset() { return dataset; }
    public void setDataset(Dataset dataset) { this.dataset = dataset; }

    public Group getGroup() { return group; }
    public void setGroup(Group group) { this.group = group; }

    public AccessType getAccessType() { return accessType; }
    public void setAccessType(AccessType accessType) { this.accessType = accessType; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
