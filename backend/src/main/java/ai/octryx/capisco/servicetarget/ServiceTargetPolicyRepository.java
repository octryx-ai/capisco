package ai.octryx.capisco.servicetarget;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceTargetPolicyRepository extends JpaRepository<ServiceTargetPolicy, Long> {

    List<ServiceTargetPolicy> findByWorkspaceIdOrderByName(Long workspaceId);

    Optional<ServiceTargetPolicy> findByWorkspaceIdAndName(Long workspaceId, String name);
}
