package ai.octryx.capisco.workflow.extension;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;

public interface TriggerSubscriptionRepository extends JpaRepository<TriggerSubscription, Long> {

    List<TriggerSubscription> findByTriggerTypeAndEnabledTrueOrderByIdAsc(String triggerType);

    List<TriggerSubscription> findAllByOrderByIdAsc();
}
