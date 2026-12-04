package ai.octryx.capisco.workflow.actionbutton;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowActionButtonRepository extends JpaRepository<WorkflowActionButton, Long> {

    Optional<WorkflowActionButton> findByName(String name);

    boolean existsByName(String name);

    List<WorkflowActionButton> findByEnabledTrueOrderByLabelAsc();

    List<WorkflowActionButton> findAllByOrderByLabelAsc();

    List<WorkflowActionButton> findByWorkflowId(Long workflowId);
}
