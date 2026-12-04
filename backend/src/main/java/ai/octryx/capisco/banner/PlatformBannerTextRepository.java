package ai.octryx.capisco.banner;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface PlatformBannerTextRepository extends JpaRepository<PlatformBannerText, Long> {
    List<PlatformBannerText> findByBannerId(Long bannerId);

    List<PlatformBannerText> findByBannerIdIn(Collection<Long> bannerIds);

    void deleteByBannerId(Long bannerId);
}
