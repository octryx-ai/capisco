package ai.octryx.capisco.ontology;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface OntologySourceSettingRepository extends JpaRepository<OntologySourceSetting, Long> {

    Optional<OntologySourceSetting> findByDataSourceId(Long dataSourceId);
}
