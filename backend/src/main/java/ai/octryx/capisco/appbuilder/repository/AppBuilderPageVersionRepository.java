package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderPageVersion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface AppBuilderPageVersionRepository extends JpaRepository<AppBuilderPageVersion, Long> {
    List<AppBuilderPageVersion> findByPageIdOrderByVersionDesc(Long pageId);
    AppBuilderPageVersion findFirstByPageIdOrderByVersionDesc(Long pageId);
    AppBuilderPageVersion findByPageIdAndVersion(Long pageId, Integer version);

    @Query("select coalesce(max(v.version),0) from AppBuilderPageVersion v where v.pageId = :pageId")
    Integer findMaxVersionByPageId(@Param("pageId") Long pageId);

    // New methods for major.minor versioning
    List<AppBuilderPageVersion> findByPageIdOrderByMajorVersionDescMinorVersionDesc(Long pageId);
    
    @Query("select coalesce(max(v.majorVersion),0) from AppBuilderPageVersion v where v.pageId = :pageId and v.isPublished = true")
    Integer findMaxPublishedMajorVersion(@Param("pageId") Long pageId);
    
    @Query("select coalesce(max(v.minorVersion),0) from AppBuilderPageVersion v where v.pageId = :pageId and v.majorVersion = :majorVersion")
    Integer findMaxMinorVersion(@Param("pageId") Long pageId, @Param("majorVersion") Integer majorVersion);
    
    AppBuilderPageVersion findFirstByPageIdAndIsPublishedTrueOrderByMajorVersionDescMinorVersionDesc(Long pageId);
    
    List<AppBuilderPageVersion> findByPageIdAndIsPublishedTrueOrderByMajorVersionDescMinorVersionDesc(Long pageId);

    AppBuilderPageVersion findFirstByPageIdAndMajorVersionAndMinorVersionOrderByIdDesc(Long pageId, Integer majorVersion, Integer minorVersion);
}
