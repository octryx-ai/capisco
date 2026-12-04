package ai.octryx.capisco.datamanagement.dataset.repository;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetMetric;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface DatasetMetricRepository extends JpaRepository<DatasetMetric, Long> {
    
    List<DatasetMetric> findAllByDatasetId(Long datasetId);
    
    @Query("SELECT COALESCE(MAX(m.displayOrder), 0) FROM DatasetMetric m WHERE m.dataset.id = :datasetId")
    Optional<Integer> findMaxDisplayOrderByDatasetId(@Param("datasetId") Long datasetId);
}
