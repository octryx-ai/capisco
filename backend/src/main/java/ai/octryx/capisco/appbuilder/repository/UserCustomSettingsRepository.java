package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.UserCustomSettings;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface UserCustomSettingsRepository extends JpaRepository<UserCustomSettings, Long> {

    List<UserCustomSettings> findByUserIdAndPageIdAndComponentIdAndSettingType(
        String userId, Long pageId, String componentId, String settingType);

    Optional<UserCustomSettings> findByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(
        String userId, Long pageId, String componentId, String settingType, String settingName);

    List<UserCustomSettings> findByUserIdAndPageIdAndComponentId(
        String userId, Long pageId, String componentId);

    Optional<UserCustomSettings> findByUserIdAndPageIdAndComponentIdAndSettingTypeAndIsDefaultTrue(
        String userId, Long pageId, String componentId, String settingType);

    void deleteByUserIdAndPageIdAndComponentIdAndSettingTypeAndSettingName(
        String userId, Long pageId, String componentId, String settingType, String settingName);

    @Modifying
    @Query(
            "UPDATE UserCustomSettings s SET s.isDefault = false WHERE s.userId = :userId AND"
                + " s.pageId = :pageId AND s.componentId = :componentId AND s.settingType ="
                + " :settingType")
    void clearAllDefaultsForSettingType(
            @Param("userId") String userId,
            @Param("pageId") Long pageId,
            @Param("componentId") String componentId,
            @Param("settingType") String settingType);

    /** Shared settings of a page component; the service filters them by the caller's tenants. */
    List<UserCustomSettings> findByPageIdAndComponentIdAndSettingTypeAndSharedTrue(
        Long pageId, String componentId, String settingType);
}
