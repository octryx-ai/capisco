package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowExecution;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowExecutionRepository extends JpaRepository<WorkflowExecution, Long> {
    Optional<WorkflowExecution> findByExecutionId(String executionId);

    List<WorkflowExecution> findByWorkflowIdOrderByStartedAtDesc(Long workflowId, Pageable pageable);

    List<WorkflowExecution> findAllByOrderByStartedAtDesc(Pageable pageable);

    List<WorkflowExecution> findByStatusOrderByStartedAtDesc(String status, Pageable pageable);

    /** Runs since a point in time - the basis of the monitoring. */
    List<WorkflowExecution> findByStartedAtAfterOrderByStartedAtDesc(
            java.time.LocalDateTime since, Pageable pageable);

    List<WorkflowExecution> findByStatusAndStartedAtAfterOrderByStartedAtDesc(
            String status, java.time.LocalDateTime since, Pageable pageable);
}
