package ai.octryx.capisco.servicetarget;

import org.springframework.data.jpa.repository.JpaRepository;

import java.time.Instant;
import java.util.Collection;
import java.util.List;

public interface ServiceClockRepository extends JpaRepository<ServiceClock, Long> {

    List<ServiceClock> findByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderById(Long workspaceId, Collection<String> types,
                                                                              String subjectId);

    List<ServiceClock> findByWorkspaceIdAndSubjectTypeInAndSubjectIdIn(Long workspaceId, Collection<String> types,
                                                                       Collection<String> subjectIds);

    List<ServiceClock> findTop200ByStateAndBreachedFalseAndDueAtLessThanEqualOrderByDueAt(ClockState state, Instant now);

    List<ServiceClock> findTop200ByStateAndWarnedFalseAndWarnAtLessThanEqualOrderByWarnAt(ClockState state, Instant now);

    List<ServiceClock> findTop500ByWorkspaceIdOrderByDueAt(Long workspaceId);
}
