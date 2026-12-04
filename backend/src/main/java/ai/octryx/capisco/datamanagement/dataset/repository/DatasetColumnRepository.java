package ai.octryx.capisco.datamanagement.dataset.repository;

import ai.octryx.capisco.datamanagement.dataset.model.DatasetColumn;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface DatasetColumnRepository extends JpaRepository<DatasetColumn, Long> {
    
    List<DatasetColumn> findAllByDatasetId(Long datasetId);
    
    List<DatasetColumn> findAllByDatasetIdAndIdIn(Long datasetId, List<Long> ids);
}
