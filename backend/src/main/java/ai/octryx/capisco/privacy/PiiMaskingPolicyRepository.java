package ai.octryx.capisco.privacy;

import org.springframework.data.jpa.repository.JpaRepository;

public interface PiiMaskingPolicyRepository extends JpaRepository<PiiMaskingPolicy, Long> {
}
