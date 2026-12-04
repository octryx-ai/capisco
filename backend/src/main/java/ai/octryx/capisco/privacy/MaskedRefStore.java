package ai.octryx.capisco.privacy;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * Masks handed out, and the values behind them (see {@link PiiMaskRef}). Registering is best effort - a failed
 * insert costs a drill-down, never the answer; resolving finds nothing for a mask that was not handed to this user,
 * and the statement then simply looks for the mask text (and finds nothing).
 */
@Component
public class MaskedRefStore {

    static final int TTL_HOURS = 12;
    /** At most this many distinct masks are remembered per answer: a 5000-row export is not a drill-down list. */
    static final int MAX_PER_ANSWER = 1000;
    private static final long PURGE_EVERY_MS = 10 * 60_000L;
    private static final Logger log = LoggerFactory.getLogger(MaskedRefStore.class);

    private final JdbcTemplate jdbc;
    private final MaskingKeys keys;
    private volatile long purgedAt;

    public MaskedRefStore(JdbcTemplate jdbc, MaskingKeys keys) {
        this.jdbc = jdbc;
        this.keys = keys;
    }

    /** Remembers mask -> value for this user. */
    public void register(String user, Map<String, String> maskToValue) {
        if (user == null || maskToValue.isEmpty()) {
            return;
        }
        try {
            purgeNowAndThen();
            Timestamp now = Timestamp.valueOf(LocalDateTime.now());
            List<Object[]> rows = new ArrayList<>();
            for (var e : maskToValue.entrySet()) {
                if (rows.size() >= MAX_PER_ANSWER) {
                    break;
                }
                String hash = keys.refHash(user, e.getKey());
                rows.add(new Object[]{hash, keys.encrypt(e.getValue()), now, hash});
            }
            jdbc.batchUpdate("INSERT INTO pii_mask_ref (ref_hash, value_enc, created_at) SELECT ?, ?, ? "
                    + "WHERE NOT EXISTS (SELECT 1 FROM pii_mask_ref WHERE ref_hash = ?)", rows);
        } catch (Exception e) {
            log.debug("Masked references not stored: {}", e.getMessage());
        }
    }

    /** The value behind a mask this user was shown, or null. */
    public String resolve(String user, String mask) {
        if (user == null || mask == null) {
            return null;
        }
        try {
            List<String> found = jdbc.queryForList("SELECT value_enc FROM pii_mask_ref WHERE ref_hash = ?",
                    String.class, keys.refHash(user, mask));
            return found.isEmpty() ? null : keys.decrypt(found.get(0));
        } catch (Exception e) {
            log.debug("Masked reference not resolved: {}", e.getMessage());
            return null;
        }
    }

    private void purgeNowAndThen() {
        long now = System.currentTimeMillis();
        if (now - purgedAt < PURGE_EVERY_MS) {
            return;
        }
        purgedAt = now;
        jdbc.update("DELETE FROM pii_mask_ref WHERE created_at < ?",
                Timestamp.valueOf(LocalDateTime.now().minusHours(TTL_HOURS)));
    }
}
