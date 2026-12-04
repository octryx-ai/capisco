package ai.octryx.capisco.application.repository;

import ai.octryx.capisco.application.model.ModuleDataSourceBindingEntity;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ModuleDataSourceBindingRepository extends JpaRepository<ModuleDataSourceBindingEntity, Long> {

    Optional<ModuleDataSourceBindingEntity> findByNeedKey(String needKey);

    List<ModuleDataSourceBindingEntity> findByModuleId(String moduleId);

    /** Whether a data source is still in use - asked before it is deleted. */
    List<ModuleDataSourceBindingEntity> findByDataSourceId(Long dataSourceId);
}
