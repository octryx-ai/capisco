package ai.octryx.capisco.help;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface HelpPageAssignmentRepository extends JpaRepository<HelpPageAssignment, Long> {
    List<HelpPageAssignment> findByPageId(Long pageId);

    List<HelpPageAssignment> findByPageIdIn(Collection<Long> pageIds);

    Optional<HelpPageAssignment> findByTargetTypeAndTargetId(HelpTargetType targetType, Long targetId);

    void deleteByPageId(Long pageId);
}
