package ai.octryx.capisco.messaging.records;

import ai.octryx.capisco.moduleapi.messaging.ModuleRecords;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.springframework.dao.DataIntegrityViolationException;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.TransactionDefinition;
import org.springframework.transaction.support.TransactionTemplate;

import java.time.Clock;
import java.time.Instant;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;

/**
 * Module records, each call in its own transaction so a module's bookkeeping commits independently of the caller.
 * Collections and keys are checked; data is stored as JSON and must stay below {@link #MAX_DATA} characters.
 */
@Service
public class ModuleRecordStore implements ModuleRecords {

    static final Pattern COLLECTION = Pattern.compile("[a-z][a-z0-9]*([.-][a-z0-9]+)*");
    static final int MAX_DATA = 40 * 1024 * 1024;
    private static final int MAX_LIST = 1000;

    private final ModuleRecordRepository records;
    private final ObjectMapper json;
    private final TransactionTemplate writes;
    private Clock clock = Clock.systemUTC();

    public ModuleRecordStore(ModuleRecordRepository records, ObjectMapper json, PlatformTransactionManager transactions) {
        this.records = records;
        this.json = json;
        this.writes = new TransactionTemplate(transactions);
        this.writes.setPropagationBehavior(TransactionDefinition.PROPAGATION_REQUIRES_NEW);
    }

    void useClock(Clock clock) {
        this.clock = clock;
    }

    @Override
    public boolean insert(String collection, String key, Long tenantId, String state, Map<String, Object> data) {
        check(collection, key);
        String body = write(data);
        try {
            return Boolean.TRUE.equals(writes.execute(s -> {
                if (records.findByCollectionAndRecordKey(collection, key).isPresent()) return false;
                records.saveAndFlush(fresh(collection, key, tenantId, state, body));
                return true;
            }));
        } catch (DataIntegrityViolationException raced) {
            return false;
        }
    }

    @Override
    public StoredRecord put(String collection, String key, Long tenantId, String state, Map<String, Object> data) {
        check(collection, key);
        String body = write(data);
        return writes.execute(s -> {
            ModuleRecord row = records.findByCollectionAndRecordKey(collection, key)
                    .orElseGet(() -> fresh(collection, key, tenantId, state, body));
            if (row.getId() != null) {
                row.setTenantId(tenantId);
                row.setState(clip(state));
                row.setData(body);
                row.setVersion(row.getVersion() + 1);
                row.setUpdatedAt(clock.instant());
            }
            return view(records.saveAndFlush(row));
        });
    }

    @Override
    public boolean replace(String collection, String key, long expectedVersion, String state, Map<String, Object> data) {
        check(collection, key);
        String body = write(data);
        Integer changed = writes.execute(s -> records.replace(collection, key, expectedVersion, clip(state), body,
                clock.instant()));
        return changed != null && changed == 1;
    }

    @Override
    public Optional<StoredRecord> find(String collection, String key) {
        check(collection, key);
        return records.findByCollectionAndRecordKey(collection, key).map(this::view);
    }

    @Override
    public List<StoredRecord> list(String collection, String state, int limit) {
        check(collection, "list");
        PageRequest page = PageRequest.of(0, Math.max(1, Math.min(limit, MAX_LIST)));
        List<ModuleRecord> rows = state == null ? records.findByCollectionOrderByUpdatedAtAscIdAsc(collection, page)
                : records.findByCollectionAndStateOrderByUpdatedAtAscIdAsc(collection, state, page);
        return rows.stream().map(this::view).toList();
    }

    @Override
    public List<StoredRecord> latest(String collection, int limit) {
        check(collection, "list");
        PageRequest page = PageRequest.of(0, Math.max(1, Math.min(limit, MAX_LIST)));
        return records.findByCollectionOrderByUpdatedAtDescIdDesc(collection, page).stream().map(this::view).toList();
    }

    @Override
    public boolean delete(String collection, String key) {
        check(collection, key);
        Integer gone = writes.execute(s -> records.deleteRecord(collection, key));
        return gone != null && gone > 0;
    }

    @Override
    public int purge(String collection, Instant before) {
        check(collection, "purge");
        Integer gone = writes.execute(s -> records.purge(collection, before));
        return gone == null ? 0 : gone;
    }

    private ModuleRecord fresh(String collection, String key, Long tenantId, String state, String body) {
        Instant now = clock.instant();
        ModuleRecord row = new ModuleRecord();
        row.setCollection(collection);
        row.setRecordKey(key);
        row.setTenantId(tenantId);
        row.setState(clip(state));
        row.setData(body);
        row.setVersion(1);
        row.setCreatedAt(now);
        row.setUpdatedAt(now);
        return row;
    }

    private StoredRecord view(ModuleRecord row) {
        Map<String, Object> data;
        try {
            data = row.getData() == null ? Map.of()
                    : json.readValue(row.getData(), new TypeReference<LinkedHashMap<String, Object>>() {});
        } catch (Exception e) {
            data = Map.of();
        }
        return new StoredRecord(row.getCollection(), row.getRecordKey(), row.getTenantId(), row.getState(), data,
                row.getVersion(), row.getCreatedAt(), row.getUpdatedAt());
    }

    private String write(Map<String, Object> data) {
        try {
            String body = json.writeValueAsString(data == null ? Map.of() : data);
            if (body.length() > MAX_DATA) throw new IllegalArgumentException("The record is too large");
            return body;
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalArgumentException("The record is not plain JSON data", e);
        }
    }

    private static void check(String collection, String key) {
        if (collection == null || collection.length() > 80 || !COLLECTION.matcher(collection).matches()) {
            throw new IllegalArgumentException("Invalid collection name");
        }
        if (key == null || key.isEmpty() || key.length() > 400 || key.chars().anyMatch(c -> c < 0x20)) {
            throw new IllegalArgumentException("Invalid record key");
        }
    }

    private static String clip(String state) {
        if (state == null) return null;
        return state.length() > 40 ? state.substring(0, 40) : state;
    }
}
