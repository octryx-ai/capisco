package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface ApprovalPolicyRepository extends JpaRepository<ApprovalPolicy, Long> {

    List<ApprovalPolicy> findByTargetType(TargetType targetType);

    Optional<ApprovalPolicy> findByTargetTypeAndTargetId(TargetType targetType, Long targetId);
}
