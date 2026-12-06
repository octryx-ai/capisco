package ai.octryx.capisco.workflow.extension;

import org.springframework.data.jpa.repository.JpaRepository;

public interface TriggerDeliveryRepository extends JpaRepository<TriggerDelivery, Long> {

    boolean existsByTriggerTypeAndIdempotencyKey(String triggerType, String idempotencyKey);
}
