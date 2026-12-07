package ai.octryx.capisco.servicetarget;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ServiceTargetPolicyVersionRepository extends JpaRepository<ServiceTargetPolicyVersion, Long> {

    List<ServiceTargetPolicyVersion> findByPolicyIdOrderByVersionDesc(Long policyId);

    Optional<ServiceTargetPolicyVersion> findByPolicyIdAndVersion(Long policyId, int version);
}
