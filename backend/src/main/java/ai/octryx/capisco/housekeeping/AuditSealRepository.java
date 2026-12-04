package ai.octryx.capisco.housekeeping;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface AuditSealRepository extends JpaRepository<AuditSeal, Long> {

    Optional<AuditSeal> findFirstByOrderByIdDesc();

    List<AuditSeal> findAllByOrderByIdAsc();
}
