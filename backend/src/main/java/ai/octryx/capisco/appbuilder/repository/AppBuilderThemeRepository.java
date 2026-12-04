package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderTheme;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface AppBuilderThemeRepository extends JpaRepository<AppBuilderTheme, Long> {
    Optional<AppBuilderTheme> findFirstByActiveTrue();
    boolean existsByName(String name);
}
