package ai.octryx.capisco.audit.repository;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

/**
 * Repository for the entity-level audit trail (table audit_log).
 */
@Repository
public interface AuditLogEntryRepository extends JpaRepository<AuditLogEntry, Long> {

    /**
     * Last entry WITH a fingerprint - it becomes the predecessor of the next
     * one. Old entries without a fingerprint (from the time before the chain)
     * are skipped, otherwise the chain would start over at every one of them.
     */
    java.util.Optional<AuditLogEntry> findTopByEntryHashIsNotNullOrderByIdDesc();

    /** The chain in write order, for verification. */
    java.util.List<AuditLogEntry> findAllByOrderByIdAsc();

    /**
     * Paged search with optional filters; a null filter matches everything.
     * Sorting is supplied via the {@link Pageable}.
     */
    @Query("SELECT a FROM AuditLogEntry a WHERE " +
           "(:entityType IS NULL OR a.entityType = :entityType) AND " +
           "(:username IS NULL OR a.username = :username)")
    Page<AuditLogEntry> search(@Param("entityType") String entityType,
                               @Param("username") String username,
                               Pageable pageable);
}
