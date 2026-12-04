package ai.octryx.capisco.audit.service;

import ai.octryx.capisco.audit.model.AuditLogEntry;
import ai.octryx.capisco.audit.repository.AuditLogEntryRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;

/**
 * Appends entries to the audit chain in its own REQUIRES_NEW transaction, which needs a separate bean for the proxy.
 * That keeps the lock short and stops a failed append from rolling back the caller's operation.
 */
@Component
public class AuditHashChain {

    /**
     * Fixed key of the chain lock. Arbitrary, but the same everywhere - it
     * names exactly one thing: "somebody is appending to the chain right now".
     */
    private static final long CHAIN_LOCK = 8_614_002_026L;

    private final AuditLogEntryRepository repository;

    private EntityManager entityManager;

    public AuditHashChain(AuditLogEntryRepository repository) {
        this.repository = repository;
    }

    /**
     * A setter instead of a field, so the chain can be built and its appending tested without a running context.
     */
    @PersistenceContext
    void setEntityManager(EntityManager entityManager) {
        this.entityManager = entityManager;
    }

    /** Append an entry to the chain; every entry comes through here so verification sees no false gaps. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public AuditLogEntry append(AuditLogEntry entry) {
        // Lock in the DATABASE, not in the process: with several instances the
        // appends would otherwise run alongside each other, read the same
        // predecessor and the chain would branch. The lock holds until commit
        // and is then released automatically - even if the instance dies in
        // between.
        entityManager.createNativeQuery("SELECT pg_advisory_xact_lock(:lockKey)")
                .setParameter("lockKey", CHAIN_LOCK)
                .getSingleResult();

        String predecessor = repository.findTopByEntryHashIsNotNullOrderByIdDesc()
                .map(AuditLogEntry::getEntryHash).orElse("");
        entry.setPrevHash(predecessor);
        entry.setEntryHash(fingerprint(entry, predecessor));
        return repository.saveAndFlush(entry);
    }

    /**
     * Fingerprint over exactly the fields that make up the audit record. If
     * somebody changes one of them afterwards, the value no longer matches.
     */
    public static String fingerprint(AuditLogEntry e, String predecessor) {
        String raw = String.join("\u001f",
                predecessor == null ? "" : predecessor,
                String.valueOf(e.getTimestamp()),
                n(e.getUsername()), n(e.getAction()), n(e.getEntityType()), n(e.getEntityId()),
                n(e.getDetails()), n(e.getTenantId()), n(e.getOutcome()),
                String.valueOf(e.getWorkflowId()), n(e.getWorkflowName()),
                String.valueOf(e.getWorkflowVersion()), n(e.getNodeId()));
        try {
            byte[] raw256 = MessageDigest.getInstance("SHA-256")
                    .digest(raw.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder(64);
            for (byte b : raw256) sb.append(String.format("%02x", b));
            return sb.toString();
        } catch (NoSuchAlgorithmException missing) {
            throw new IllegalStateException("SHA-256 not available", missing);
        }
    }

    private static String n(String s) {
        return s == null ? "" : s;
    }
}
