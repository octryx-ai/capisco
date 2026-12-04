package ai.octryx.capisco.banner;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface PlatformBannerDismissalRepository extends JpaRepository<PlatformBannerDismissal, Long> {
    boolean existsByBannerIdAndUsername(Long bannerId, String username);

    @Query("SELECT d.bannerId FROM PlatformBannerDismissal d WHERE d.username = :username")
    List<Long> findBannerIdsByUsername(@Param("username") String username);

    long countByBannerId(Long bannerId);

    @Modifying
    @Query("DELETE FROM PlatformBannerDismissal d WHERE d.bannerId = :bannerId")
    int deleteByBannerId(@Param("bannerId") Long bannerId);
}
