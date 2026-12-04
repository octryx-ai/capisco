package ai.octryx.capisco.assistant;

import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Single-instance/Recreate runtime. Persistent change stamp: revoke/regrant never resurrects the
 * old conversation scope.
 */
@Service
public class AssistantDataPolicyScope {
    private final AssistantDataPolicyEpochRepository repository;
    private final TransactionTemplate tx;

    public AssistantDataPolicyScope(
            AssistantDataPolicyEpochRepository repository, PlatformTransactionManager manager) {
        this.repository = repository;
        tx = new TransactionTemplate(manager);
        tx.setPropagationBehavior(
                org.springframework.transaction.TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    public synchronized String token(String fingerprint) {
        return tx.execute(
                status -> {
                    var row = repository.locked().orElseGet(AssistantDataPolicyEpoch::new);
                    if (!fingerprint.equals(row.fingerprint)) {
                        row.fingerprint = fingerprint;
                        row.token = java.util.UUID.randomUUID().toString();
                        repository.saveAndFlush(row);
                    }
                    return row.token;
                });
    }
}
