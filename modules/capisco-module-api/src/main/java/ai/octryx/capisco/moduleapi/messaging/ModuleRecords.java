package ai.octryx.capisco.moduleapi.messaging;

import java.time.Instant;
import java.util.List;
import java.util.Map;
import java.util.Optional;

/**
 * A durable store of small JSON records a module keeps for itself: configuration, intake, indexes and diagnostics.
 * A record is unique per collection and key; {@code state} is a short indexed label for listing work.
 */
public interface ModuleRecords {

    /** Stores the record unless the key exists; true when it was stored. Safe against concurrent callers. */
    boolean insert(String collection, String key, Long tenantId, String state, Map<String, Object> data);

    /** Inserts or replaces the record. */
    StoredRecord put(String collection, String key, Long tenantId, String state, Map<String, Object> data);

    /** Replaces the record only if it still has the given version; false when someone changed it meanwhile. */
    boolean replace(String collection, String key, long expectedVersion, String state, Map<String, Object> data);

    Optional<StoredRecord> find(String collection, String key);

    /** Records of a collection, optionally of one state, oldest change first. */
    List<StoredRecord> list(String collection, String state, int limit);

    /** Records of a collection, newest change first. */
    List<StoredRecord> latest(String collection, int limit);

    boolean delete(String collection, String key);

    /** Deletes records of a collection last changed before the given time; returns how many. */
    int purge(String collection, Instant before);

    /** One stored record; {@code data} is a plain JSON value map. */
    record StoredRecord(String collection, String key, Long tenantId, String state, Map<String, Object> data,
                        long version, Instant createdAt, Instant updatedAt) {

        public String text(String name) {
            Object value = data.get(name);
            return value == null ? null : String.valueOf(value);
        }
    }
}
