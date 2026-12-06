package ai.octryx.capisco.datamanagement.dataset.repository;

import ai.octryx.capisco.datamanagement.dataset.model.Dataset;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

@Repository
public interface DatasetRepository extends JpaRepository<Dataset, Long> {
    
    boolean existsByName(String name);
    
    /** Names are unique per owner only; callers check the page names this dataset (see AssistantPageOutline). */
    Dataset findFirstByNameOrderByIdAsc(String name);
}
