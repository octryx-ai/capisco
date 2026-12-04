package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.QueryDefinition;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface QueryDefinitionRepository extends JpaRepository<QueryDefinition, Long> {
    List<QueryDefinition> findAllByOrderByNameAsc();
    Optional<QueryDefinition> findByName(String name);
}
