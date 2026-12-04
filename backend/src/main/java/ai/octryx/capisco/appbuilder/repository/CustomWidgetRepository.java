package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.CustomWidget;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface CustomWidgetRepository extends JpaRepository<CustomWidget, Long> {

    boolean existsByName(String name);

    List<CustomWidget> findByEnabledTrueOrderByLabelAsc();
}
