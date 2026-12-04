package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowApproval;
import ai.octryx.capisco.workflow.model.ApprovalStatus;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowApprovalRepository extends JpaRepository<WorkflowApproval, Long> {
    Optional<WorkflowApproval> findByApprovalId(String approvalId);

    @Query("SELECT a FROM WorkflowApproval a WHERE a.tenantId = :tenantId AND a.status = 'PENDING' ORDER BY a.createdAt DESC")
    List<WorkflowApproval> findPendingByTenant(@Param("tenantId") String tenantId);

    @Query("SELECT a FROM WorkflowApproval a WHERE a.tenantId = :tenantId " +
           "AND a.status = 'PENDING' " +
           "AND (a.expiresAt IS NULL OR a.expiresAt > :now) " +
           "AND (a.allowSelfApproval = true OR a.requestedBy != :username) " +
           "ORDER BY a.createdAt DESC")
    List<WorkflowApproval> findApprovableByUser(
            @Param("tenantId") String tenantId, 
            @Param("username") String username,
            @Param("now") LocalDateTime now);

    @Query("SELECT a FROM WorkflowApproval a WHERE a.requestedBy = :username AND a.tenantId = :tenantId ORDER BY a.createdAt DESC")
    List<WorkflowApproval> findByRequestedByAndTenant(@Param("username") String username, @Param("tenantId") String tenantId);

    @Query("SELECT a FROM WorkflowApproval a WHERE a.status = 'PENDING' AND a.expiresAt IS NOT NULL AND a.expiresAt <= :now")
    List<WorkflowApproval> findExpiredApprovals(@Param("now") LocalDateTime now);

    @Query("SELECT COUNT(a) FROM WorkflowApproval a WHERE a.tenantId = :tenantId AND a.status = 'PENDING'")
    Long countPendingByTenant(@Param("tenantId") String tenantId);

    @Query("SELECT COUNT(a) FROM WorkflowApproval a WHERE a.tenantId = :tenantId " +
           "AND a.status = 'PENDING' " +
           "AND (a.expiresAt IS NULL OR a.expiresAt > :now) " +
           "AND (a.allowSelfApproval = true OR a.requestedBy != :username)")
    Long countApprovableByUser(
            @Param("tenantId") String tenantId, 
            @Param("username") String username,
            @Param("now") LocalDateTime now);

    List<WorkflowApproval> findByTenantIdAndStatusOrderByCreatedAtDesc(String tenantId, ApprovalStatus status);
}