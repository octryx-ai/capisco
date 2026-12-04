package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.DialogDefinition;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface DialogDefinitionRepository extends JpaRepository<DialogDefinition, Long> {
    List<DialogDefinition> findAllByOrderByNameAsc();
    Optional<DialogDefinition> findByName(String name);
}
