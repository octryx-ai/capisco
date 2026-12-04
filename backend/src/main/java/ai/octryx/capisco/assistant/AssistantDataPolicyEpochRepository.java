package ai.octryx.capisco.assistant;
import org.springframework.data.jpa.repository.*;
import jakarta.persistence.LockModeType;
public interface AssistantDataPolicyEpochRepository extends JpaRepository<AssistantDataPolicyEpoch,Long> {
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("select e from AssistantDataPolicyEpoch e where e.id=1")
    java.util.Optional<AssistantDataPolicyEpoch> locked();
}
