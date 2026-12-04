package ai.octryx.capisco.appbuilder.repository;

import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval;
import ai.octryx.capisco.appbuilder.model.AppBuilderActionApproval.Status;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface AppBuilderActionApprovalRepository extends JpaRepository<AppBuilderActionApproval, Long> {

    List<AppBuilderActionApproval> findByStatusOrderByRequestedAtDesc(Status status);

    List<AppBuilderActionApproval> findTop100ByOrderByRequestedAtDesc();

    List<AppBuilderActionApproval> findByPageIdAndStatus(Long pageId, Status status);
}
