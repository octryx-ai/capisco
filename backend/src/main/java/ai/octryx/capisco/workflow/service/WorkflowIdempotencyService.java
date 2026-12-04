package ai.octryx.capisco.workflow.service;

import ai.octryx.capisco.workflow.model.WorkflowIdempotencyKey;
import ai.octryx.capisco.workflow.repository.WorkflowIdempotencyKeyRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Makes sure a business operation is processed only once; the key is recorded in its own transaction
 * so a rollback of the run does not forget it.
 */
@Service
public class WorkflowIdempotencyService {

    private static final Logger logger = LoggerFactory.getLogger(WorkflowIdempotencyService.class);

    private final WorkflowIdempotencyKeyRepository repository;

    public WorkflowIdempotencyService(WorkflowIdempotencyKeyRepository repository) {
        this.repository = repository;
    }

    /** What {@link #remember} would answer, without recording: a dry run must not make the real run a repeat. */
    @Transactional(readOnly = true)
    public Map<String, Object> peek(String scope, String key) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scope", scope);
        out.put("key", key);
        var present = repository.findByScopeAndKey(scope, key);
        out.put("firstTime", present.isEmpty());
        present.ifPresent(p -> {
            out.put("firstSeenAt", p.getFirstSeenAt());
            out.put("note", p.getNote());
        });
        out.put("dryRun", true);
        return out;
    }

    /** Records the key if new; "firstTime" says whether it was, "firstSeenAt" and "note" describe the record. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public Map<String, Object> remember(String scope, String key, String note) {
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("scope", scope);
        out.put("key", key);

        var present = repository.findByScopeAndKey(scope, key);
        if (present.isPresent()) {
            out.put("firstTime", false);
            out.put("firstSeenAt", present.get().getFirstSeenAt());
            out.put("note", present.get().getNote());
            return out;
        }
        try {
            WorkflowIdempotencyKey fresh = new WorkflowIdempotencyKey();
            fresh.setScope(scope);
            fresh.setKey(key);
            fresh.setNote(note);
            fresh.setFirstSeenAt(LocalDateTime.now());
            repository.save(fresh);
            out.put("firstTime", true);
            out.put("firstSeenAt", fresh.getFirstSeenAt());
        } catch (RuntimeException e) {
            // Concurrent runs: the unique constraint decides, the loser counts as a repeat.
            logger.info("Idempotency key '{}/{}' was created concurrently: {}", scope, key, e.getMessage());
            out.put("firstTime", false);
            out.put("note", "created concurrently");
        }
        return out;
    }
}
