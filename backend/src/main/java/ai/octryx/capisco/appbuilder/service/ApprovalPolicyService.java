package ai.octryx.capisco.appbuilder.service;

import ai.octryx.capisco.appbuilder.model.ApprovalPolicy;
import ai.octryx.capisco.appbuilder.model.ApprovalPolicy.TargetType;
import ai.octryx.capisco.appbuilder.repository.ApprovalPolicyRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.access.AccessDeniedException;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.util.List;

/**
 * Decides whether a write target requires approval, and enforces it. Called
 * from the write services THEMSELVES (not only in the controller), so that
 * every path to the target passes the check.
 */
@Service
public class ApprovalPolicyService {

    private static final Logger log = LoggerFactory.getLogger(ApprovalPolicyService.class);

    private final ApprovalPolicyRepository repo;

    public ApprovalPolicyService(ApprovalPolicyRepository repo) {
        this.repo = repo;
    }

    /** Requires approval when an active policy exists for the target OR for "all" (targetId null). */
    @Transactional(readOnly = true)
    public boolean requiresApproval(TargetType targetType, Long targetId) {
        return repo.findByTargetType(targetType).stream()
                .filter(ApprovalPolicy::isEnabled)
                .anyMatch(p -> p.getTargetId() == null || p.getTargetId().equals(targetId));
    }

    /**
     * Throws 403 when the target requires approval and the current call does
     * NOT originate from an approved execution. Holds for every role - ADMIN
     * too writes policed targets only over the approval path.
     */
    @Transactional(readOnly = true)
    public void enforce(TargetType targetType, Long targetId, String targetName) {
        if (!requiresApproval(targetType, targetId)) return;
        if (ApprovalExecutionContext.isActive()) {
            log.info("Policy {}/{}: write access through an approved execution (request {})",
                    targetType, targetId, ApprovalExecutionContext.activeApprovalId());
            return;
        }
        throw new AccessDeniedException(
                "Writing to '" + targetName + "' requires a four-eyes approval. "
                        + "Please submit it through an approval button (queue: /approvals).");
    }

    @Transactional(readOnly = true)
    public List<ApprovalPolicy> list() {
        return repo.findAll();
    }

    @Transactional
    public ApprovalPolicy upsert(TargetType targetType, Long targetId, boolean enabled, String note, String user) {
        ApprovalPolicy p = repo.findByTargetTypeAndTargetId(targetType, targetId).orElseGet(ApprovalPolicy::new);
        p.setTargetType(targetType);
        p.setTargetId(targetId);
        p.setEnabled(enabled);
        p.setNote(note);
        if (p.getCreatedBy() == null) p.setCreatedBy(user);
        ApprovalPolicy saved = repo.save(p);
        log.info("Approval policy {} for {}/{} (by '{}')",
                enabled ? "aktiviert" : "deaktiviert", targetType, targetId, user);
        return saved;
    }

    @Transactional
    public void delete(Long id) {
        repo.deleteById(id);
    }
}
