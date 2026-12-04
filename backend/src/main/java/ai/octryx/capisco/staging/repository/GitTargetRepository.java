package ai.octryx.capisco.staging.repository;

import ai.octryx.capisco.staging.model.GitTarget;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface GitTargetRepository extends JpaRepository<GitTarget, Long> {
}
