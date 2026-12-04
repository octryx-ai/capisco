package ai.octryx.capisco.instance;

import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.time.LocalDateTime;
import java.util.HexFormat;

/**
 * "Has this already been handled?" answered for the whole cluster, e.g. an OAuth code exchanged once on any pod.
 * Only a SHA-256 of the value is stored, since the value may be a live credential.
 */
@Service
public class SharedOnce {

    private static final Logger log = LoggerFactory.getLogger(SharedOnce.class);

    private final TransactionTemplate writes;
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    public SharedOnce(PlatformTransactionManager transactions) {
        this.writes = new TransactionTemplate(transactions);
    }

    private void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> {
            entityManager.createNativeQuery("""
                CREATE TABLE IF NOT EXISTS shared_once (
                    purpose   varchar(64)  NOT NULL,
                    token     char(64)     NOT NULL,
                    seen_at   timestamp    NOT NULL DEFAULT now(),
                    expires_at timestamp   NOT NULL,
                    PRIMARY KEY (purpose, token)
                )
                """).executeUpdate();
            entityManager.createNativeQuery(
                    "CREATE INDEX IF NOT EXISTS idx_shared_once_expiry"
                            + " ON shared_once (expires_at)").executeUpdate();
        });
        ready = true;
    }

    /**
     * Records the value; the insert itself answers whether this pod is the first anywhere in the cluster.
     * {@code minutes} is how long the answer is worth keeping.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public boolean firstSighting(String purpose, String value, int minutes) {
        if (value == null || value.isBlank()) {
            return true;
        }
        ensure();
        int inserted = entityManager.createNativeQuery("""
            INSERT INTO shared_once (purpose, token, expires_at)
            VALUES (:purpose, :token, :expires)
            ON CONFLICT (purpose, token) DO NOTHING
            """)
            .setParameter("purpose", purpose)
            .setParameter("token", hash(value))
            .setParameter("expires", LocalDateTime.now().plusMinutes(minutes))
            .executeUpdate();
        return inserted == 1;
    }

    /**
     * Forgets an unsuccessful attempt, so a genuine retry is not blocked.
     *
     * <p>The counterpart to the insert, and the reason the original code
     * removed from its set on failure: refusing a retry of something that never
     * succeeded turns one transient failure into a permanent one.
     */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public void forget(String purpose, String value) {
        if (value == null || value.isBlank()) {
            return;
        }
        ensure();
        entityManager.createNativeQuery(
                "DELETE FROM shared_once WHERE purpose = :purpose AND token = :token")
                .setParameter("purpose", purpose).setParameter("token", hash(value))
                .executeUpdate();
    }

    /** Drops what has expired. Called from a leased task, so once per cluster. */
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public int purgeExpired() {
        ensure();
        int gone = entityManager.createNativeQuery(
                "DELETE FROM shared_once WHERE expires_at < now()").executeUpdate();
        if (gone > 0) {
            log.debug("Dropped {} expired one-time markers", gone);
        }
        return gone;
    }

    private static String hash(String value) {
        try {
            MessageDigest digest = MessageDigest.getInstance("SHA-256");
            return HexFormat.of().formatHex(digest.digest(value.getBytes(StandardCharsets.UTF_8)));
        } catch (Exception e) {
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }
}
