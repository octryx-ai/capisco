package ai.octryx.capisco.messaging.records;

import jakarta.persistence.*;
import lombok.Getter;
import lombok.Setter;

import java.time.Instant;

/** A JSON record a module keeps for itself, unique per collection and key; {@code version} guards concurrent writes. */
@Entity
@Table(name = "module_record",
        uniqueConstraints = @UniqueConstraint(name = "uk_module_record_key", columnNames = {"collection", "record_key"}),
        indexes = @Index(name = "idx_module_record_state", columnList = "collection,state,updated_at"))
@Getter
@Setter
public class ModuleRecord {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "collection", nullable = false, length = 80, updatable = false)
    private String collection;

    @Column(name = "record_key", nullable = false, length = 400, updatable = false)
    private String recordKey;

    @Column(name = "tenant_id")
    private Long tenantId;

    @Column(name = "state", length = 40)
    private String state;

    @Column(name = "data", columnDefinition = "TEXT")
    private String data;

    @Column(name = "version", nullable = false)
    private long version;

    @Column(name = "created_at", nullable = false, updatable = false)
    private Instant createdAt;

    @Column(name = "updated_at", nullable = false)
    private Instant updatedAt;
}
