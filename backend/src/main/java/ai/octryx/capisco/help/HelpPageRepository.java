package ai.octryx.capisco.help;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface HelpPageRepository extends JpaRepository<HelpPage, Long> {
    Optional<HelpPage> findByUuid(String uuid);

    Optional<HelpPage> findBySlug(String slug);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT p FROM HelpPage p WHERE p.uuid = :uuid")
    Optional<HelpPage> lockByUuid(@Param("uuid") String uuid);

    List<HelpPage> findByDefaultPageTrue();

    List<HelpPage> findByPublishedRevisionIsNotNull();

    List<HelpPage> findAllByOrderBySlugAsc();
}
