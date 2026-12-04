package ai.octryx.capisco.privacy;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface PiiFieldClassificationRepository extends JpaRepository<PiiFieldClassification, Long> {

    List<PiiFieldClassification> findByDataSourceId(Long dataSourceId);

    Optional<PiiFieldClassification> findByDataSourceIdAndTableNameAndColumnName(Long dataSourceId, String tableName,
                                                                                String columnName);
}
