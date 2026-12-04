package ai.octryx.capisco.listmanager.model;

import ai.octryx.capisco.group.Group;
import ai.octryx.capisco.tenant.Tenant;
import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.ManyToOne;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;

import java.time.LocalDateTime;

/**
 * Who a list is available to: one tenant, and optionally one group inside it. A list can be released to any
 * number of tenants this way.
 */
@Entity
@Table(name = "listmanager_list_availability",
        uniqueConstraints = @UniqueConstraint(
                name = "uk_listmanager_availability",
                columnNames = {"list_definition_id", "tenant_id", "group_id"}))
public class ListAvailability {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "list_definition_id", nullable = false)
    private ListDefinition listDefinition;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "tenant_id", nullable = false)
    private Tenant tenant;

    /** Null means the whole tenant. */
    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "group_id")
    private Group group;

    /**
     * Where this came from, kept because an imported release and one somebody
     * granted here are different claims - and a re-import may only touch its
     * own.
     */
    @Column(name = "origin", length = 32)
    private String origin = "MANUAL";

    @Column(name = "created_at")
    private LocalDateTime createdAt;

    @PrePersist
    void onCreate() {
        createdAt = LocalDateTime.now();
    }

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

    public Group getGroup() {
        return group;
    }

    public void setGroup(Group group) {
        this.group = group;
    }

    public String getOrigin() {
        return origin;
    }

    public void setOrigin(String origin) {
        this.origin = origin;
    }

    public LocalDateTime getCreatedAt() {
        return createdAt;
    }

    public void setCreatedAt(LocalDateTime createdAt) {
        this.createdAt = createdAt;
    }
}
