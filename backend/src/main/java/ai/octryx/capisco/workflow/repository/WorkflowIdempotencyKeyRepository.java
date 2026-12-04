package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.WorkflowIdempotencyKey;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface WorkflowIdempotencyKeyRepository extends JpaRepository<WorkflowIdempotencyKey, Long> {
    Optional<WorkflowIdempotencyKey> findByScopeAndKey(String scope, String key);
}
