package ai.octryx.capisco.i18n.repository;

import ai.octryx.capisco.i18n.model.TranslationUsage;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface TranslationUsageRepository extends JpaRepository<TranslationUsage, Long> {
    List<TranslationUsage> findByTranslationKeyIn(Collection<String> keys);

    List<TranslationUsage> findByOwnerTypeAndOwnerId(String ownerType, String ownerId);

    List<TranslationUsage> findByOwnerType(String ownerType);

    @Modifying
    @Query("DELETE FROM TranslationUsage u WHERE u.ownerType = :type AND u.ownerId = :id")
    void deleteByOwner(String type, String id);

    boolean existsByTranslationKeyAndOwnerType(String key, String ownerType);
}
