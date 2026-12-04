package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderTemplate;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AppBuilderTemplateRepository extends JpaRepository<AppBuilderTemplate, Long> {
    List<AppBuilderTemplate> findAllByOrderByNameAsc();
}
