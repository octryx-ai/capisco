package ai.octryx.capisco.audit.repository;

import ai.octryx.capisco.audit.model.AccessLogEntry;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

/**
 * Access to the technical AccessLogEntry (table {@code audit_logs}); every query sorts by timestamp descending to match the composite indexes.
 * The {@code findBy...} lists are unbounded; switch to {@code Pageable} before using them in a UI.
 */
@Repository
public interface AccessLogEntryRepository extends JpaRepository<AccessLogEntry, Long> {

    /**
     * Find audit logs by username
     */
    List<AccessLogEntry> findByUsernameOrderByTimestampDesc(String username);

    /**
     * Find audit logs by action type
     */
    List<AccessLogEntry> findByActionOrderByTimestampDesc(String action);

    /**
     * Find audit logs within a date range
     */
    List<AccessLogEntry> findByTimestampBetweenOrderByTimestampDesc(LocalDateTime startDate, LocalDateTime endDate);

    /**
     * All calls whose endpoint contains the text; {@code LIKE '%...%'} cannot use a B-tree index.
     * If it matters: prefix search with {@code text_pattern_ops}, a trigram index, or a separate path column.
     */
    List<AccessLogEntry> findByEndpointContainingOrderByTimestampDesc(String endpoint);

    /**
     * Find audit logs for a specific session
     */
    List<AccessLogEntry> findBySessionIdOrderByTimestampDesc(String sessionId);

    /** Deletes entries older than the timestamp (see {@link ai.octryx.capisco.audit.service.AccessLogRetention}) and returns the count. */
    @org.springframework.data.jpa.repository.Modifying
    @Query("DELETE FROM AccessLogEntry a WHERE a.timestamp < :cutoff")
    int deleteOlderThan(@Param("cutoff") LocalDateTime cutoff);

    /**
     * Search audit logs with multiple criteria
     */
    @Query("SELECT a FROM AccessLogEntry a WHERE " +
           "(:username IS NULL OR a.username = :username) AND " +
           "(:action IS NULL OR a.action = :action) AND " +
           "(:endpoint IS NULL OR a.endpoint LIKE %:endpoint%) AND " +
           "(:fromDate IS NULL OR a.timestamp >= :fromDate) AND " +
           "(:toDate IS NULL OR a.timestamp <= :toDate) " +
           "ORDER BY a.timestamp DESC")
    List<AccessLogEntry> searchAccessLogEntries(
        @Param("username") String username,
        @Param("action") String action,
        @Param("endpoint") String endpoint,
        @Param("fromDate") LocalDateTime fromDate,
        @Param("toDate") LocalDateTime toDate
    );
}