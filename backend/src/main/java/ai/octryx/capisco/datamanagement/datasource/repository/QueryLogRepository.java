package ai.octryx.capisco.datamanagement.datasource.repository;

import ai.octryx.capisco.datamanagement.datasource.model.QueryLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import java.util.Optional;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;

@Repository
public interface QueryLogRepository extends JpaRepository<QueryLog, Long> {
    
    // Find query logs by data source id
    List<QueryLog> findByDataSourceId(Long dataSourceId);
    
    // Find query logs by username
    List<QueryLog> findByUsername(String username);
    
    // Find query logs by data source id and date range
    List<QueryLog> findByDataSourceIdAndExecutedAtBetween(
            Long dataSourceId, LocalDateTime startDate, LocalDateTime endDate);
    
    // Find query logs by status
    List<QueryLog> findByStatus(String status);
    
    // Find query logs by data source id and status
    List<QueryLog> findByDataSourceIdAndStatus(Long dataSourceId, String status);
    
    // Find recent query logs (with limit)
    List<QueryLog> findTop10ByOrderByExecutedAtDesc();

    // ---- Query monitoring --------------------------------------

    @EntityGraph(attributePaths = "dataSource", type = EntityGraph.EntityGraphType.LOAD)
    List<QueryLog> findByExecutedAtAfterOrderByExecutionTimeDesc(LocalDateTime since, Pageable page);

    @EntityGraph(attributePaths = "dataSource", type = EntityGraph.EntityGraphType.LOAD)
    List<QueryLog> findByExecutedAtAfterOrderByExecutedAtDesc(LocalDateTime since, Pageable page);

    @EntityGraph(attributePaths = "dataSource", type = EntityGraph.EntityGraphType.LOAD)
    Optional<QueryLog> findByQueryId(String queryId);

    /**
     * Grouped by query shape - the view that is actually usable. A single slow query is a
     * coincidence; the same shape a hundred times is a finding.
     */
    @Query("""
           select q.fingerprint, count(q), avg(q.executionTime), max(q.executionTime),
                  max(q.id), max(q.executedAt),
                  sum(case when q.status = 'SUCCESS' then 0 else 1 end)
           from QueryLog q
           where q.executedAt > :since and q.fingerprint is not null
           group by q.fingerprint
           order by max(q.executionTime) desc
           """)
    List<Object[]> grouped(@Param("since") LocalDateTime since, Pageable page);

    @Query("select count(q) from QueryLog q where q.executedAt > :since")
    long count(@Param("since") LocalDateTime since);

    @Query("select count(q) from QueryLog q where q.executedAt > :since and q.status <> 'SUCCESS'")
    long countErrors(@Param("since") LocalDateTime since);

    @Query("select count(q) from QueryLog q where q.executedAt > :since and q.executionTime >= :threshold")
    long countSlow(@Param("since") LocalDateTime since, @Param("threshold") long threshold);

    @Query("select coalesce(max(q.executionTime), 0) from QueryLog q where q.executedAt > :since")
    Long slowest(@Param("since") LocalDateTime since);

    /**
     * Housekeeping. Without it the table grows without limit - and the
     * monitoring of all things would be the cause of the next problem.
     */
    @Modifying
    @Query("delete from QueryLog q where q.executedAt < :before")
    int deleteOlderThan(@Param("before") LocalDateTime before);
}
