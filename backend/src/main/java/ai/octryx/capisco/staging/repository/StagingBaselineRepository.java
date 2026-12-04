package ai.octryx.capisco.staging.repository;

import ai.octryx.capisco.staging.model.StagingBaseline;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface StagingBaselineRepository extends JpaRepository<StagingBaseline, Long> {
}
