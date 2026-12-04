package ai.octryx.capisco.monitoring;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface MonitoringAlertRepository extends JpaRepository<MonitoringAlert, Long> {

    Optional<MonitoringAlert> findByFingerprint(String fingerprint);

    List<MonitoringAlert> findByResolvedAtIsNull();
}
