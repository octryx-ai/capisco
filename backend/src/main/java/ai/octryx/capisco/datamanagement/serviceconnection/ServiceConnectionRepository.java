package ai.octryx.capisco.datamanagement.serviceconnection;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface ServiceConnectionRepository extends JpaRepository<ServiceConnection, Long> {
    Optional<ServiceConnection> findByName(String name);
}
