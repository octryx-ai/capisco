package ai.octryx.capisco.servicetarget;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Collection;
import java.util.List;

public interface ServiceClockEventRepository extends JpaRepository<ServiceClockEvent, Long> {

    List<ServiceClockEvent> findTop100ByWorkspaceIdAndSubjectTypeInAndSubjectIdOrderByAtDescIdDesc(Long workspaceId,
                                                                                                  Collection<String> types,
                                                                                                  String subjectId);
}
