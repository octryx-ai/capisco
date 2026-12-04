package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderPage;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AppBuilderPageRepository extends JpaRepository<AppBuilderPage, Long> {
    @org.springframework.data.jpa.repository.Lock(jakarta.persistence.LockModeType.PESSIMISTIC_WRITE)
    @org.springframework.data.jpa.repository.Query("select p from AppBuilderPage p where p.id = :id")
    java.util.Optional<AppBuilderPage> lockById(@org.springframework.data.repository.query.Param("id") Long id);

    List<AppBuilderPage> findByDesignIdOrderByIdAsc(String designId);

    /** The pages of one application, whichever design they were built in. */
    List<AppBuilderPage> findByApplicationIdOrderByIdAsc(Long applicationId);
}

