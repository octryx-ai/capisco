package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.JobStatus;
import ai.octryx.capisco.workflow.model.WorkflowJob;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowJobRepository extends JpaRepository<WorkflowJob, Long> {
    Optional<WorkflowJob> findByJobId(String jobId);

    List<WorkflowJob> findByStatus(JobStatus status);

    List<WorkflowJob> findByWorkflowIdOrderByCreatedAtDesc(Long workflowId);

    @Query("SELECT j FROM WorkflowJob j WHERE j.scheduledTime <= :now AND j.status IN :statuses ORDER BY j.priority DESC, j.scheduledTime ASC")
    List<WorkflowJob> findJobsReadyForExecution(@Param("now") LocalDateTime now, @Param("statuses") List<JobStatus> statuses);

    @Query("SELECT j FROM WorkflowJob j WHERE j.status = 'RUNNING' AND j.startedAt < :cutoffTime")
    List<WorkflowJob> findStaleRunningJobs(@Param("cutoffTime") LocalDateTime cutoffTime);

    @Query("SELECT j FROM WorkflowJob j WHERE j.status = 'SCHEDULED' AND j.scheduledTime BETWEEN :gracePeriodStart AND :now")
    List<WorkflowJob> findMissedJobs(@Param("gracePeriodStart") LocalDateTime gracePeriodStart, @Param("now") LocalDateTime now);

    long countByStatus(JobStatus status);

    @Query("SELECT " +
           "COUNT(*) as total, " +
           "COUNT(CASE WHEN j.status = 'SCHEDULED' THEN 1 END) as scheduled, " +
           "COUNT(CASE WHEN j.status = 'RUNNING' THEN 1 END) as running, " +
           "COUNT(CASE WHEN j.status = 'COMPLETED' THEN 1 END) as completed, " +
           "COUNT(CASE WHEN j.status = 'FAILED' THEN 1 END) as failed, " +
           "COUNT(CASE WHEN j.status = 'CANCELLED' THEN 1 END) as cancelled, " +
           "COUNT(CASE WHEN j.status = 'RETRY_SCHEDULED' THEN 1 END) as retryScheduled " +
           "FROM WorkflowJob j")
    Object[] getQueueStatistics();
}