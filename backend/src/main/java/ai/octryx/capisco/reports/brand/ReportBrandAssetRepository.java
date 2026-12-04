package ai.octryx.capisco.reports.brand;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ReportBrandAssetRepository extends JpaRepository<ReportBrandAsset, Long> {
    Optional<ReportBrandAsset> findByUuid(String uuid);

    List<ReportBrandAsset> findByProfileId(Long profileId);
}
