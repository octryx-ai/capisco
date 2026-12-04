package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowEventWait;
import org.springframework.data.jpa.repository.JpaRepository;

import java.time.LocalDateTime;
import java.util.List;

public interface WorkflowEventWaitRepository extends JpaRepository<WorkflowEventWait, Long> {
    /** Waits for an event, oldest first. */
    List<WorkflowEventWait> findByEventNameAndStatusOrderByIdAsc(
            String eventName, WorkflowEventWait.Status status);

    List<WorkflowEventWait> findByStatusOrderByIdDesc(WorkflowEventWait.Status status);

    /** Expired waits, for the timeout run. */
    List<WorkflowEventWait> findByStatusAndWaitUntilLessThan(
            WorkflowEventWait.Status status, LocalDateTime timestamp);
}
