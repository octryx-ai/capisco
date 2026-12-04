package ai.octryx.capisco.datamanagement.cloudaccount;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface CloudAccountRepository extends JpaRepository<CloudAccount, Long> {
    List<CloudAccount> findAllByOrderByNameAsc();
    Optional<CloudAccount> findByName(String name);
}
