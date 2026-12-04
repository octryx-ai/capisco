package ai.octryx.capisco.environment;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface EnvironmentVariableRepository extends JpaRepository<EnvironmentVariable, Long> {
    Optional<EnvironmentVariable> findByName(String name);
    List<EnvironmentVariable> findAllByOrderByNameAsc();
}
