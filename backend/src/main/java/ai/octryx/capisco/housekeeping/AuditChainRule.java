package ai.octryx.capisco.housekeeping;

import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Propagation;
import org.springframework.transaction.annotation.Transactional;

import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.util.HexFormat;
import java.util.List;
import java.util.Map;

/**
 * The audit trail, shortened only behind a seal written in the same transaction as the delete.
 * Entries from before the chain existed have no hash and are removed by age without anchoring.
 */
@Component
public class AuditChainRule implements HousekeepingRule {

    private final JdbcTemplate jdbc;
    private final AuditSealRepository seals;

    public AuditChainRule(JdbcTemplate jdbc, AuditSealRepository seals) {
        this.jdbc = jdbc;
        this.seals = seals;
    }

    @Override
    public String id() {
        return "audit-chain";
    }

    @Override
    public String title() {
        return "Audit trail (hash chained)";
    }

    @Override
    public String explains() {
        return "Removes audit entries older than the set number of days, and writes a signed"
                + " seal first: what range went, how many, and the hash the surviving chain"
                + " hangs off. Verification checks that join, so nothing can leave unsealed.";
    }

    @Override
    public Unit unit() {
        return Unit.DAYS;
    }

    /*
     * A year. Long enough that this rule is not what somebody trips over, and
     * short enough to be an actual decision rather than "never" spelled with a
     * number.
     */
    @Override
    public int defaultKeep() {
        return 365;
    }

    /** A month is the floor. Below that the trail stops being a trail. */
    @Override
    public int minimumKeep() {
        return 30;
    }

    private Timestamp cutoff(int days) {
        return Timestamp.from(Instant.now().minus(java.time.Duration.ofDays(days)));
    }

    @Override
    public long wouldRemove(int keep) {
        Long count = jdbc.queryForObject(
                "SELECT count(*) FROM audit_log WHERE timestamp < ?", Long.class, cutoff(keep));
        return count == null ? 0 : count;
    }

    /**
     * Seal, then delete, in one transaction.
     *
     * <p>{@code REQUIRES_NEW} because the runner calls every rule from a loop:
     * this one must commit or roll back on its own, and must not be able to
     * take another rule's work down with it or be taken down by it.
     */
    @Override
    @Transactional(propagation = Propagation.REQUIRES_NEW)
    public long remove(int keep) {
        Timestamp before = cutoff(keep);

        /*
         * In id order, which for this table is also write order - the chain is
         * built that way and the unique index on prev_hash keeps it that way.
         * The running hash below depends on that order and would otherwise
         * produce a different answer for the same set of entries.
         */
        List<Map<String, Object>> doomed = jdbc.queryForList(
                "SELECT id, timestamp, entry_hash FROM audit_log WHERE timestamp < ?"
                        + " ORDER BY id ASC", before);
        if (doomed.isEmpty()) {
            return 0;
        }

        MessageDigest digest = sha256();
        String lastHash = null;
        for (Map<String, Object> row : doomed) {
            Object hash = row.get("entry_hash");
            if (hash != null) {
                digest.update(hash.toString().getBytes(StandardCharsets.UTF_8));
                lastHash = hash.toString();
            }
        }

        Map<String, Object> first = doomed.get(0);
        Map<String, Object> last = doomed.get(doomed.size() - 1);
        String previousSeal = seals.findFirstByOrderByIdDesc()
                .map(AuditSeal::getSealHash).orElse(null);

        AuditSeal seal = new AuditSeal(
                "housekeeping",
                asLong(first.get("id")), asLong(last.get("id")),
                asInstant(first.get("timestamp")), asInstant(last.get("timestamp")),
                doomed.size(), lastHash,
                HexFormat.of().formatHex(digest.digest()),
                previousSeal);
        seal.setSealHash(hash(seal.fingerprintSource()));
        seals.saveAndFlush(seal);

        return jdbc.update("DELETE FROM audit_log WHERE timestamp < ?", before);
    }

    private static Long asLong(Object value) {
        return value == null ? null : ((Number) value).longValue();
    }

    private static Instant asInstant(Object value) {
        if (value instanceof Timestamp t) {
            return t.toInstant();
        }
        if (value instanceof Instant i) {
            return i;
        }
        if (value instanceof LocalDateTime l) {
            return l.atZone(java.time.ZoneId.systemDefault()).toInstant();
        }
        return null;
    }

    static String hash(String value) {
        return HexFormat.of().formatHex(sha256().digest(value.getBytes(StandardCharsets.UTF_8)));
    }

    private static MessageDigest sha256() {
        try {
            return MessageDigest.getInstance("SHA-256");
        } catch (NoSuchAlgorithmException e) {
            // Required of every Java platform. If it is missing, nothing here works.
            throw new IllegalStateException("SHA-256 is not available", e);
        }
    }
}
