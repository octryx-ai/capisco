package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowEvent;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface WorkflowEventRepository extends JpaRepository<WorkflowEvent, Long> {
    @Query("SELECT e FROM WorkflowEvent e WHERE e.status = 'PENDING' ORDER BY e.priority DESC, e.triggeredAt ASC")
    List<WorkflowEvent> findPendingEvents();
}