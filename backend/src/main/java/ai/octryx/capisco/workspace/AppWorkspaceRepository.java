package ai.octryx.capisco.workspace;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;
import java.util.Optional;

public interface AppWorkspaceRepository extends JpaRepository<AppWorkspace, Long> {
    List<AppWorkspace> findAllByOrderBySortOrderAscNameAsc();
    Optional<AppWorkspace> findByKey(String key);
    boolean existsByBuiltInTrue();
}
