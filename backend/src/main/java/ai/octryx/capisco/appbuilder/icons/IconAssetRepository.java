package ai.octryx.capisco.appbuilder.icons;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface IconAssetRepository extends JpaRepository<IconAsset, Long> {
    Optional<IconAsset> findByIconKey(String iconKey);

    List<IconAsset> findAllByOrderByIconKeyAsc();
}
