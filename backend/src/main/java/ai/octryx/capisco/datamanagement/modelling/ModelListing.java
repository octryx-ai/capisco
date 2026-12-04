package ai.octryx.capisco.datamanagement.modelling;

import jakarta.persistence.EntityManager;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/** Lists stored schema models and the versions of one model. */
final class ModelListing {

    private ModelListing() {
    }

    /** What this model has said over time, newest first. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> versions(EntityManager entityManager, String uuid) {
        List<Object[]> rows = entityManager.createNativeQuery("""
            SELECT version, content_hash, note, changed_by, changed_at,
                   jsonb_array_length(objects) AS objects
              FROM schema_model_version WHERE model_uuid = :uuid ORDER BY version DESC
            """).setParameter("uuid", uuid).getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> version = new LinkedHashMap<>();
            version.put("version", row[0]);
            version.put("hash", row[1]);
            version.put("note", row[2]);
            version.put("changedBy", row[3]);
            version.put("changedAt", row[4]);
            version.put("objects", row[5]);
            out.add(version);
        }
        return out;
    }

    /** The models of a data source. */
    @SuppressWarnings("unchecked")
    static List<Map<String, Object>> list(EntityManager entityManager, Long dataSourceId) {
        String where = dataSourceId == null ? "" : " WHERE m.datasource_id = :ds";
        var query = entityManager.createNativeQuery("""
            SELECT m.uuid, m.name, m.description, m.datasource_id, d.name AS datasource_name,
                   m.schema_name, m.content_hash, m.created_by, m.created_at,
                   jsonb_array_length(m.objects) AS objects
              FROM schema_model m
              LEFT JOIN datasources d ON d.id = m.datasource_id
            """ + where + " ORDER BY m.created_at DESC");
        if (dataSourceId != null) {
            query.setParameter("ds", dataSourceId);
        }
        List<Object[]> rows = query.getResultList();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Object[] row : rows) {
            Map<String, Object> entry = new LinkedHashMap<>();
            entry.put("uuid", row[0]);
            entry.put("name", row[1]);
            entry.put("description", row[2]);
            entry.put("dataSourceId", row[3]);
            entry.put("dataSource", row[4]);
            entry.put("schema", row[5]);
            entry.put("fingerprint", row[6]);
            entry.put("createdBy", row[7]);
            entry.put("createdAt", row[8]);
            entry.put("objects", row[9]);
            out.add(entry);
        }
        return out;
    }
}
