package ai.octryx.capisco.banner;

import jakarta.persistence.LockModeType;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface PlatformBannerRepository extends JpaRepository<PlatformBanner, Long> {
    Optional<PlatformBanner> findByUuid(String uuid);

    /** Row lock for saving: two admins saving at once - the second sees the new revision (409). */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT b FROM PlatformBanner b WHERE b.uuid = :uuid")
    Optional<PlatformBanner> lockByUuid(@Param("uuid") String uuid);

    List<PlatformBanner> findByEnabledTrue();

    List<PlatformBanner> findAllByOrderByCreatedAtDesc();
}
