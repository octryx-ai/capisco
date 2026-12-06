package ai.octryx.capisco.appbuilder.model;

import jakarta.persistence.*;
import org.hibernate.annotations.BatchSize;
import lombok.Data;
import lombok.NoArgsConstructor;
import lombok.AllArgsConstructor;
import org.hibernate.annotations.CreationTimestamp;
import org.hibernate.annotations.UpdateTimestamp;

import java.time.LocalDateTime;
import java.util.List;

@Entity
@Table(name = "mapping_lists")
@Data
@NoArgsConstructor
@AllArgsConstructor
public class MappingList {
    
    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;
    
    @Column(nullable = false)
    private String name;
    
    @Column(length = 1000)
    private String description;
    
    @Column(nullable = false)
    private String type; // "general", "currency", "status", etc.
    
    /** Likewise: otherwise one statement per list. */
    @OneToMany(mappedBy = "mappingList", cascade = CascadeType.ALL, orphanRemoval = true, fetch = FetchType.LAZY)
    @BatchSize(size = 100)
    private List<MappingItem> items;
    
    @CreationTimestamp
    @Column(name = "created_at", nullable = false, updatable = false)
    private LocalDateTime createdAt;
    
    @UpdateTimestamp
    @Column(name = "updated_at", nullable = false)
    private LocalDateTime updatedAt;
    
    @Column(name = "created_by")
    private String createdBy;
    
    @Column(name = "updated_by")
    private String updatedBy;
    
    @Column(name = "is_active", nullable = false)
    private Boolean isActive = true;
    
    /** Owning workspace; null = Global (see workspace.ownership). */
    @Column(name = "workspace_id")
    private Long workspaceId;

    @Column(name = "is_system", nullable = false)
    private Boolean isSystem = false; // System lists cannot be deleted

    /**
     * Stable identifier across environments, assigned once and kept through export and import. Numeric ids and names
     * differ between environments.
     */
    @Column(name = "uuid", length = 36, unique = true)
    private String uuid;

    @PrePersist
    public void assignIdentifier() {
        if (uuid == null || uuid.isBlank()) {
            uuid = java.util.UUID.randomUUID().toString();
        }
    }

    public String getUuid() {
        return uuid;
    }

    public void setUuid(String uuid) {
        this.uuid = uuid;
    }
}