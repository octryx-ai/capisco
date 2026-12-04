package ai.octryx.capisco.datamanagement.modelling;

import com.fasterxml.jackson.databind.ObjectMapper;
import ai.octryx.capisco.datamanagement.datasource.model.DataSource;
import ai.octryx.capisco.datamanagement.datasource.repository.DataSourceRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.stereotype.Service;
import org.springframework.transaction.PlatformTransactionManager;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionTemplate;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Set;
import java.util.UUID;

/**
 * The wanted state of a schema, kept as a versioned document rather than as a list of statements.
 */
@Service
public class SchemaModelService {

    private final SchemaFingerprint fingerprints;
    private final DataSourceRepository dataSources;
    private final TransactionTemplate writes;
    private final ai.octryx.capisco.audit.service.AuditTrailService audit;
    private final ObjectMapper mapper = new ObjectMapper();

    /**
     * Whether the tables are known to exist, so read paths do not repeat the DDL on every request.
     */
    private volatile boolean ready;

    @PersistenceContext
    private EntityManager entityManager;

    public SchemaModelService(SchemaFingerprint fingerprints, DataSourceRepository dataSources,
                              PlatformTransactionManager transactions,
                              ai.octryx.capisco.audit.service.AuditTrailService
                                      audit) {
        this.fingerprints = fingerprints;
        this.dataSources = dataSources;
        this.writes = new TransactionTemplate(transactions);
        this.audit = audit;
    }

    /** Creates the store once the application is up, in a transaction of its own. */
    @EventListener(ApplicationReadyEvent.class)
    public void createStore() {
        try {
            ensure();
        } catch (RuntimeException e) {
            // Never a reason for the application not to start; the rest works without the modeller.
            org.slf4j.LoggerFactory.getLogger(SchemaModelService.class)
                    .warn("The schema model store could not be created at startup;"
                            + " it will be retried on first use: {}", e.getMessage());
        }
    }

    private void ensure() {
        if (ready) {
            return;
        }
        writes.executeWithoutResult(status -> ModellingTables.createModelTables(entityManager));
        ready = true;
    }

    /** Reads a live schema and keeps it as the first model, including anything added by hand. */
    @Transactional
    public Map<String, Object> adopt(long dataSourceId, String schema, String name, String actor) {
        ensure();
        DataSource source = dataSources.findById(dataSourceId).orElseThrow(
                () -> new IllegalArgumentException("There is no data source " + dataSourceId + "."));
        SchemaFingerprint.Snapshot snapshot = fingerprints.read(source, schema);
        if (snapshot.objects().isEmpty()) {
            throw new IllegalStateException("Schema '" + snapshot.schema() + "' of "
                    + source.getName() + " holds nothing to model. Check the schema name -"
                    + " an empty model would report every object of the real schema as"
                    + " unclaimed the first time it is compared.");
        }

        String uuid = UUID.randomUUID().toString();
        String json = write(snapshot.objects());
        entityManager.createNativeQuery("""
            INSERT INTO schema_model (uuid, name, description, datasource_id, schema_name,
                    objects, content_hash, adopted_from, created_by)
            VALUES (:uuid, :name, :description, :ds, :schema, CAST(:objects AS jsonb),
                    :hash, :from, :actor)
            """)
            .setParameter("uuid", uuid)
            .setParameter("name", name == null || name.isBlank()
                    ? snapshot.schema() + " as adopted" : name.trim())
            .setParameter("description", "Read from " + source.getName() + " on "
                    + snapshot.takenAt())
            .setParameter("ds", dataSourceId)
            .setParameter("schema", snapshot.schema())
            .setParameter("objects", json)
            .setParameter("hash", snapshot.fingerprint())
            .setParameter("from", source.getName())
            .setParameter("actor", actor)
            .executeUpdate();

        /* Adopting reads function bodies too, so it is audited. */
        audit.record("ADOPT", "SCHEMA_MODEL", uuid, "Read " + snapshot.objects().size()
                + " objects from " + source.getName() + " / " + snapshot.schema());

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("uuid", uuid);
        out.put("dataSource", source.getName());
        out.put("schema", snapshot.schema());
        out.put("objects", snapshot.objects().size());
        out.put("fingerprint", snapshot.fingerprint());
        out.put("counts", countByKind(snapshot.objects()));
        out.put("message", "Adopted as it stands. From now on the drift report says what has"
                + " changed since - including anything somebody adds by hand.");
        return out;
    }

    /** Replaces the whole object list of the model and keeps the previous version. */
    @Transactional
    public Map<String, Object> replace(String uuid, List<SchemaObject> objects, String note,
                                       String actor) {
        ensure();
        Model current = require(uuid);
        if (objects == null || objects.isEmpty()) {
            throw new IllegalArgumentException("A model with nothing in it would report every"
                    + " object of every environment as unclaimed. If the intent is to start"
                    + " again, adopt the schema instead.");
        }
        /*
         * Rehashed on the way in, so a caller cannot make different definitions compare as equal.
         */
        List<SchemaObject> rehashed = new ArrayList<>();
        for (SchemaObject object : objects) {
            rehashed.add(SchemaObject.of(object.kind(), object.name(), object.definition(),
                    object.facts()));
        }

        String json = write(rehashed);
        String hash = SchemaObject.sha256(json);
        int version = ((Number) entityManager.createNativeQuery(
                "SELECT coalesce(max(version), 0) + 1 FROM schema_model_version"
                        + " WHERE model_uuid = :uuid")
                .setParameter("uuid", uuid).getSingleResult()).intValue();

        entityManager.createNativeQuery("""
            INSERT INTO schema_model_version (model_uuid, version, objects, content_hash, note,
                    changed_by)
            VALUES (:uuid, :version, CAST(:objects AS jsonb), :hash, :note, :actor)
            """).setParameter("uuid", uuid).setParameter("version", version)
            .setParameter("objects", json).setParameter("hash", hash)
            .setParameter("note", note).setParameter("actor", actor).executeUpdate();

        entityManager.createNativeQuery("""
            UPDATE schema_model SET objects = CAST(:objects AS jsonb), content_hash = :hash
             WHERE uuid = :uuid
            """).setParameter("objects", json).setParameter("hash", hash)
            .setParameter("uuid", uuid).executeUpdate();

        audit.record("UPDATE", "SCHEMA_MODEL", uuid, "Version " + version + " of "
                + current.name() + ": " + rehashed.size() + " objects"
                + (note == null || note.isBlank() ? "" : " - " + note));

        Map<String, Object> out = new LinkedHashMap<>();
        out.put("uuid", uuid);
        out.put("version", version);
        out.put("objects", rehashed.size());
        out.put("was", current.objects().size());
        out.put("counts", countByKind(rehashed));
        out.put("message", "Version " + version + " of " + current.name() + ": "
                + rehashed.size() + " objects. Nothing has been applied anywhere - plan it"
                + " against an environment to see what it would take there.");
        return out;
    }

    /** What this model has said over time, newest first. */
    public List<Map<String, Object>> versions(String uuid) {
        ensure();
        return ModelListing.versions(entityManager, uuid);
    }

    /** The models of a data source. */
    public List<Map<String, Object>> list(Long dataSourceId) {
        ensure();
        return ModelListing.list(entityManager, dataSourceId);
    }

    /** One model, as objects keyed the way the comparison wants them. */
    public Model require(String uuid) {
        ensure();
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT m.uuid, m.name, m.datasource_id, m.schema_name, m.objects::text
              FROM schema_model m WHERE m.uuid = :uuid
            """).setParameter("uuid", uuid).getResultList();
        if (rows.isEmpty()) {
            throw new IllegalArgumentException("There is no schema model " + uuid + ".");
        }
        Object[] row = rows.get(0);
        return new Model(String.valueOf(row[0]), String.valueOf(row[1]),
                ((Number) row[2]).longValue(), String.valueOf(row[3]), read(String.valueOf(row[4])));
    }

    public record Model(String uuid, String name, long dataSourceId, String schema,
                        List<SchemaObject> objects) {

        public Map<String, SchemaObject> byKey() {
            Map<String, SchemaObject> out = new LinkedHashMap<>();
            for (SchemaObject object : objects) {
                out.put(object.key(), object);
            }
            return out;
        }
    }

    /** Object keys somebody has decided may exist without being modelled. */
    @SuppressWarnings("unchecked")
    public Set<String> acknowledged(String modelUuid) {
        ensure();
        List<String> keys = entityManager.createNativeQuery(
                "SELECT object_key FROM schema_model_acknowledged WHERE model_uuid = :uuid")
                .setParameter("uuid", modelUuid).getResultList();
        return Set.copyOf(keys);
    }

    /** Records that an unclaimed object is allowed to be there. */
    @Transactional
    public Map<String, Object> acknowledge(String modelUuid, String objectKey, String reason,
                                           String actor) {
        ensure();
        if (reason == null || reason.isBlank()) {
            throw new IllegalArgumentException("Acknowledging needs a reason. Without one this"
                    + " only silences the report, and the next person has to work out why.");
        }
        require(modelUuid);
        entityManager.createNativeQuery("""
            INSERT INTO schema_model_acknowledged (model_uuid, object_key, reason,
                    acknowledged_by)
            VALUES (:uuid, :key, :reason, :actor)
            ON CONFLICT (model_uuid, object_key)
            DO UPDATE SET reason = :reason, acknowledged_by = :actor, acknowledged_at = now()
            """)
            .setParameter("uuid", modelUuid).setParameter("key", objectKey)
            .setParameter("reason", reason.trim()).setParameter("actor", actor)
            .executeUpdate();
        /* Audited because it takes something off the drift report. */
        audit.record("ACKNOWLEDGE", "SCHEMA_MODEL", modelUuid,
                objectKey + " allowed: " + reason.trim());
        return Map.of("model", modelUuid, "object", objectKey, "reason", reason.trim(),
                "message", "Recorded. It will not be reported as unclaimed again.");
    }

    static Map<String, Integer> countByKind(List<SchemaObject> objects) {
        Map<String, Integer> counts = new LinkedHashMap<>();
        for (SchemaObject object : objects) {
            counts.merge(object.kind(), 1, Integer::sum);
        }
        return counts;
    }

    private String write(List<SchemaObject> objects) {
        try {
            return mapper.writeValueAsString(objects);
        } catch (Exception e) {
            throw new IllegalStateException("The model could not be stored: " + e.getMessage(), e);
        }
    }

    private List<SchemaObject> read(String json) {
        try {
            return List.of(mapper.readValue(json, SchemaObject[].class));
        } catch (Exception e) {
            throw new IllegalStateException("The stored model cannot be read: " + e.getMessage(), e);
        }
    }
}
