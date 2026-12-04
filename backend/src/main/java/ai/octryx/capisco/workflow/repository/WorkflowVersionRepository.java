package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface WorkflowVersionRepository extends JpaRepository<WorkflowVersion, Long> {
    List<WorkflowVersion> findByWorkflowIdOrderByVersionDesc(Long workflowId);

    Optional<WorkflowVersion> findByWorkflowIdAndVersion(Long workflowId, Integer version);

    Optional<WorkflowVersion> findByWorkflowIdAndDraftTrue(Long workflowId);

    long countByWorkflowId(Long workflowId);
}