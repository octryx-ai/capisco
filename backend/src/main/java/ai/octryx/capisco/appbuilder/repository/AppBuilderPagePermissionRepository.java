package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderPagePermission;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Collection;
import java.util.List;

@Repository
public interface AppBuilderPagePermissionRepository extends JpaRepository<AppBuilderPagePermission, Long> {

    List<AppBuilderPagePermission> findByPageId(Long pageId);

    List<AppBuilderPagePermission> findByPageIdIn(Collection<Long> pageIds);

    List<AppBuilderPagePermission> findByPageIdAndPermission(Long pageId, AppBuilderPagePermission.Permission permission);

    void deleteByPageId(Long pageId);
}
