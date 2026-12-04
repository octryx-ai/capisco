package ai.octryx.capisco.housekeeping;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DatasetRetentionRepository extends JpaRepository<DatasetRetentionRule, Long> {

    Optional<DatasetRetentionRule> findByUuid(String uuid);

    List<DatasetRetentionRule> findAllByOrderByNameAsc();
}
