package ai.octryx.capisco.staging.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Imports approval policies, personal-data decisions and module data source bindings. */
final class ImportBindings {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    private final ImportDb db;

    ImportBindings(ImportDb db) {
        this.db = db;
    }

    /** The local id of a policy's target: data source by uuid then name, dataset by name. */
    Long policyTarget(JsonNode content) {
        if ("DATASET_WRITE".equals(text(content, "targetType"))) {
            return db.firstId("SELECT id FROM datasets WHERE name = :w", text(content, "targetName"));
        }
        Long id = db.firstId("SELECT id FROM datasources WHERE uuid = :w", text(content, "targetUuid"));
        return id != null ? id : db.firstId("SELECT id FROM datasources WHERE name = :w", text(content, "targetName"));
    }

    /** id, enabled, note of the matching local policy, or null. */
    Object[] policyHere(JsonNode content) {
        boolean all = "ALL".equals(policyTargetRef(content));
        Long target = all ? null : policyTarget(content);
        if (!all && target == null) return null;
        var q = db.em().createNativeQuery("SELECT id, enabled, note FROM approval_policy "
                        + "WHERE target_type = :t AND " + (all ? "target_id IS NULL" : "target_id = :id"))
                .setParameter("t", text(content, "targetType"));
        if (!all) q.setParameter("id", target);
        List<?> rows = q.getResultList();
        return rows.isEmpty() ? null : (Object[]) rows.get(0);
    }

    /** A four-eyes policy, matched by type and target. */
    String approvalPolicy(JsonNode content, String user) {
        String type = text(content, "targetType");
        if (type == null) return "skipped";
        boolean all = "ALL".equals(policyTargetRef(content));
        Long target = all ? null : policyTarget(content);
        if (!all && target == null) {
            logger.warn("Approval policy {} names target '{}', which does not exist here - skipped",
                    type, text(content, "targetName"));
            return "skipped";
        }
        boolean enabled = flag(content, "enabled", true);
        String note = text(content, "note");
        Object[] here = policyHere(content);
        if (here == null) {
            db.em().createNativeQuery("INSERT INTO approval_policy "
                            + "(target_type, target_id, enabled, note, created_by, created_at) "
                            + "VALUES (:t, CAST(:id AS bigint), :e, :n, :u, now())")
                    .setParameter("t", type).setParameter("id", target).setParameter("e", enabled)
                    .setParameter("n", note).setParameter("u", user).executeUpdate();
            return "created";
        }
        if (Objects.equals(String.valueOf(here[1]), String.valueOf(enabled)) && Objects.equals(here[2], note)) {
            return "unchanged";
        }
        db.em().createNativeQuery("UPDATE approval_policy SET enabled = :e, note = :n WHERE id = :id")
                .setParameter("e", enabled).setParameter("n", note)
                .setParameter("id", ((Number) here[0]).longValue()).executeUpdate();
        return "changed";
    }

    /** The data source a binding names: by uuid, then by name. */
    Long bindingSource(JsonNode content) {
        Long id = db.firstId("SELECT id FROM datasources WHERE uuid = :w", text(content, "dataSourceUuid"));
        return id != null ? id : db.firstId("SELECT id FROM datasources WHERE name = :w", text(content, "dataSourceName"));
    }

    /** The decision on one column here: [id, masked, mask_type, note], or null. */
    Object[] piiFieldHere(Long source, JsonNode content) {
        List<?> hits = db.em().createNativeQuery("SELECT id, masked, mask_type, note FROM pii_field_classification "
                        + "WHERE data_source_id = :d AND table_name = :t AND column_name = :c")
                .setParameter("d", source).setParameter("t", text(content, "table"))
                .setParameter("c", text(content, "column")).getResultList();
        return hits.isEmpty() ? null : (Object[]) hits.get(0);
    }

    /** A decision on personal data, matched by data source, table and column. */
    String piiField(JsonNode content, String user) {
        String table = text(content, "table");
        String column = text(content, "column");
        if (table == null || column == null) return "skipped";
        Long source = bindingSource(content);
        if (source == null) {
            logger.warn("Personal data decision {}.{} names data source '{}', which does not exist here - skipped",
                    table, column, text(content, "dataSourceName"));
            return "skipped";
        }
        boolean masked = flag(content, "masked", false);
        String type = masked ? text(content, "maskType") : null;
        Object[] here = piiFieldHere(source, content);
        if (here == null) {
            db.em().createNativeQuery("INSERT INTO pii_field_classification (data_source_id, table_name, "
                            + "column_name, masked, mask_type, note, decided_by, decided_at) "
                            + "VALUES (:d, :t, :c, :m, :y, :n, :u, now())")
                    .setParameter("d", source).setParameter("t", table).setParameter("c", column)
                    .setParameter("m", masked).setParameter("y", type).setParameter("n", text(content, "note"))
                    .setParameter("u", user).executeUpdate();
            return "created";
        }
        if (Objects.equals(String.valueOf(here[1]), String.valueOf(masked)) && Objects.equals(here[2], type)
                && Objects.equals(here[3], text(content, "note"))) {
            return "unchanged";
        }
        db.em().createNativeQuery("UPDATE pii_field_classification SET masked = :m, mask_type = :y, note = :n, "
                        + "decided_by = :u, decided_at = now() WHERE id = :id")
                .setParameter("m", masked).setParameter("y", type).setParameter("n", text(content, "note"))
                .setParameter("u", user).setParameter("id", ((Number) here[0]).longValue()).executeUpdate();
        return "changed";
    }

    /** A module binding, matched by its need key (unique per installation). */
    String moduleBinding(JsonNode content, String user) {
        String need = text(content, "needKey");
        String module = text(content, "moduleId");
        if (need == null || module == null) return "skipped";
        Long source = bindingSource(content);
        if (source == null) {
            logger.warn("Module binding '{}' names data source '{}', which does not exist here - skipped",
                    need, text(content, "dataSourceName"));
            return "skipped";
        }
        Number here = (Number) db.firstValue("SELECT datasource_id FROM module_datasource_bindings WHERE need_key = :w", need);
        if (here == null) {
            db.em().createNativeQuery("INSERT INTO module_datasource_bindings "
                            + "(need_key, module_id, datasource_id, updated_by, updated_on) VALUES (:n, :m, :d, :u, now())")
                    .setParameter("n", need).setParameter("m", module).setParameter("d", source)
                    .setParameter("u", user).executeUpdate();
            return "created";
        }
        if (here.longValue() == source) return "unchanged";
        db.em().createNativeQuery("UPDATE module_datasource_bindings SET module_id = :m, datasource_id = :d, "
                        + "updated_by = :u, updated_on = now() WHERE need_key = :n")
                .setParameter("n", need).setParameter("m", module).setParameter("d", source)
                .setParameter("u", user).executeUpdate();
        return "changed";
    }
}
