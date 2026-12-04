package ai.octryx.capisco.help;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.Optional;

public interface HelpAssetRepository extends JpaRepository<HelpAsset, Long> {
    Optional<HelpAsset> findByUuid(String uuid);

    @Modifying
    @Query("DELETE FROM HelpAsset a WHERE a.pageId = :pageId")
    int deleteByPageId(@Param("pageId") Long pageId);
}
