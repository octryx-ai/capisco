package ai.octryx.capisco.housekeeping;

import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;

import java.time.LocalDateTime;
import java.util.List;

public interface HousekeepingRunRepository extends JpaRepository<HousekeepingRun, Long> {

    List<HousekeepingRun> findByOrderByRanAtDesc(Pageable pageable);

    /**
     * The newest run per rule, for the overview.
     *
     * <p>One query rather than one per rule: the overview lists every rule
     * there is, and asking the database once per row is how a page that looks
     * cheap turns into thirty round trips.
     */
    @Query("SELECT r FROM HousekeepingRun r WHERE r.ranAt = "
            + "(SELECT MAX(r2.ranAt) FROM HousekeepingRun r2 WHERE r2.ruleId = r.ruleId)")
    List<HousekeepingRun> latestPerRule();

    long deleteByRanAtBefore(LocalDateTime cutoff);
}
