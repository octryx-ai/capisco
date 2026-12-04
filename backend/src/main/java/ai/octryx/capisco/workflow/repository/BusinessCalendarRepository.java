package ai.octryx.capisco.workflow.repository;

import ai.octryx.capisco.workflow.model.BusinessCalendar;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface BusinessCalendarRepository extends JpaRepository<BusinessCalendar, Long> {
    Optional<BusinessCalendar> findByName(String name);
}
