package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.repository.AuditLogEntryRepository;
import ai.octryx.capisco.workflow.service.TenantResolver;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.security.authentication.AnonymousAuthenticationToken;
import org.springframework.security.core.Authentication;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.stereotype.Service;

import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Entity-level audit trail of CRUD-style actions on workflows, pages, themes, templates, data sources and action buttons.
 * {@link #record(String, String, String, String)} never throws, so an audit failure never breaks the operation itself.
 */
@Service
public class AuditTrailService {

    private static final Logger logger = LoggerFactory.getLogger(AuditTrailService.class);

    /** Details longer than this are truncated - no full JSON blobs in the audit trail. */
    static final int MAX_DETAILS_LENGTH = 500;

    private final AuditLogEntryRepository repository;
    private final AuditHashChain chain;

    /*
     * Optional so that the audit package does not require the housekeeping one.
     * An installation that never shortens the trail has no seals to check, and
     * the check reports exactly that.
     */
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private ai.octryx.capisco.housekeeping.AuditSealCheck seals;

    public AuditTrailService(AuditLogEntryRepository repository, AuditHashChain chain) {
        this.repository = repository;
        this.chain = chain;
    }

    /**
     * Records an audited action with the user from the security context ("system" when anonymous) and the tenant from
     * {@link TenantResolver}; any exception is logged, never propagated.
     *
     * @param action     e.g. CREATE / UPDATE / DELETE / ACTIVATE
     * @param entityType e.g. WORKFLOW / APPBUILDER_PAGE / THEME / TEMPLATE / DATASOURCE / ACTION_BUTTON
     * @param entityId   identifier of the affected entity (as string)
     * @param details    short human-readable description (e.g. the object's name)
     */
    public void record(String action, String entityType, String entityId, String details) {
        try {
            AuditLogEntry entry = new AuditLogEntry();
            entry.setTimestamp(Instant.now());
            entry.setUsername(currentUsername());
            entry.setAction(action);
            entry.setEntityType(entityType);
            entry.setEntityId(entityId);
            entry.setDetails(truncate(ai.octryx.capisco.security.ApprovalDecision.annotate(details)));
            entry.setTenantId(TenantResolver.resolveTenant());
            entry.setOutcome("SUCCESS");
            chain.append(entry);
        } catch (Exception e) {
            // Fail-safe: an audit problem must never break the actual operation.
            logger.warn("Failed to record audit log entry ({} {} {}): {}",
                    action, entityType, entityId, e.getMessage());
        }
    }

    private String currentUsername() {
        try {
            Authentication auth = SecurityContextHolder.getContext().getAuthentication();
            if (auth == null || !auth.isAuthenticated() || auth instanceof AnonymousAuthenticationToken) {
                return "system";
            }
            String name = auth.getName();
            return name != null && !name.isBlank() ? name : "system";
        } catch (Exception e) {
            return "system";
        }
    }

    /**
     * Write a business audit record out of a flow and FAIL on error, unlike {@link #record}: the entry is the record.
     * Each entry carries the previous one's fingerprint; {@link AuditHashChain} serialises appends with a database lock.
     */
    public AuditLogEntry writeAuditEntry(String action, String entityType, String entityId,
                                          String details, String outcome,
                                          Long workflowId, String workflowName,
                                          Integer workflowVersion, String nodeId,
                                          String username, String tenantId) {
        AuditLogEntry entry = new AuditLogEntry();
        entry.setTimestamp(Instant.now());
        entry.setUsername(username != null && !username.isBlank() ? username : currentUsername());
        entry.setAction(action);
        entry.setEntityType(entityType);
        entry.setEntityId(entityId);
        entry.setDetails(truncate(ai.octryx.capisco.security.ApprovalDecision.annotate(details)));
        entry.setTenantId(tenantId != null ? tenantId : TenantResolver.resolveTenant());
        entry.setOutcome(outcome != null ? outcome : "SUCCESS");
        entry.setWorkflowId(workflowId);
        entry.setWorkflowName(workflowName);
        entry.setWorkflowVersion(workflowVersion);
        entry.setNodeId(nodeId);

        return chain.append(entry);
    }

    /** Recompute the chain; returns the first entry that no longer matches, or null. Entries from before the chain are skipped. */
    public Map<String, Object> verifyChain() {
        List<AuditLogEntry> allEntries = repository.findAllByOrderByIdAsc();
        String expectedPredecessor = null;
        String oldestPrevHash = null;
        long checked = 0;
        for (AuditLogEntry e : allEntries) {
            if (e.getEntryHash() == null) continue;
            String predecessor = expectedPredecessor == null ? e.getPrevHash() : expectedPredecessor;
            // The first chained entry has nothing earlier to check against; the seal check below covers its prev_hash.
            if (oldestPrevHash == null) oldestPrevHash = e.getPrevHash();
            String expected = AuditHashChain.fingerprint(e, predecessor);
            if (!expected.equals(e.getEntryHash())) {
                Map<String, Object> result = new LinkedHashMap<>();
                result.put("intact", false);
                result.put("brokenAtId", e.getId());
                result.put("checked", checked);
                result.put("total", allEntries.size());
                if (seals != null) result.put("sealing", seals.check(oldestPrevHash));
                return result;
            }
            expectedPredecessor = e.getEntryHash();
            checked++;
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("checked", checked);
        result.put("total", allEntries.size());

        /*
         * A trail whose links hold can still be missing its oldest entries. "Intact" therefore means both: the links
         * hold and everything that left the trail did so under a seal.
         */
        Map<String, Object> sealing = seals == null ? null : seals.check(oldestPrevHash);
        result.put("intact", sealing == null || Boolean.TRUE.equals(sealing.get("intact")));
        if (sealing != null) result.put("sealing", sealing);
        return result;
    }

    private String truncate(String details) {
        if (details == null || details.length() <= MAX_DETAILS_LENGTH) {
            return details;
        }
        return details.substring(0, MAX_DETAILS_LENGTH - 3) + "...";
    }
}
