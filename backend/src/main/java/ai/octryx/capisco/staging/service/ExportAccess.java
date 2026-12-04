package ai.octryx.capisco.staging.service;

import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Exports tenants, roles, groups, module bindings, personal-data decisions and approval policies. */
final class ExportAccess {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    private final ExportDb db;

    ExportAccess(ExportDb db) {
        this.db = db;
    }

    /**
     * Which data source a module uses for which need - by the source's uuid. Configuration, not data: without it a
     * module finds no external schema to read from and stays empty.
     */
    @SuppressWarnings("unchecked")
    void collectModuleBindings(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT b.need_key, b.module_id, d.uuid, d.name FROM module_datasource_bindings b "
                            + "JOIN datasources d ON d.id = b.datasource_id "
                            + "WHERE coalesce(d.local_only, false) = false").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("needKey", z[0]);
                o.put("moduleId", z[1]);
                o.put("dataSourceUuid", z[2]);
                o.put("dataSourceName", z[3]);
                files.put("module-bindings/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("module-bindings");
            logger.warn("Module bindings not exported: {}", e.getMessage());
        }
    }

    /**
     * The per-field decisions on personal data: masked yes/no and how, per data source column. They travel with the
     * data source (by uuid, then name) - a stage without them would show unmasked what the source stage masks.
     */
    @SuppressWarnings("unchecked")
    void collectPiiFields(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT p.table_name, p.column_name, p.masked, p.mask_type, p.note, d.uuid, d.name "
                            + "FROM pii_field_classification p JOIN datasources d ON d.id = p.data_source_id "
                            + "WHERE coalesce(d.local_only, false) = false").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("table", z[0]);
                o.put("column", z[1]);
                o.put("masked", z[2]);
                o.put("maskType", z[3]);
                o.put("note", z[4]);
                o.put("dataSourceUuid", z[5]);
                o.put("dataSourceName", z[6]);
                files.put("pii-fields/" + fileName(z[6] + "__" + z[0] + "__" + z[1]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("pii-fields");
            logger.warn("Personal data decisions not exported: {}", e.getMessage());
        }
    }

    /**
     * Four-eyes policies, with their target by a stable reference: a data source by uuid, a dataset by name, null for
     * every target of the type. A policy on a "local only" source stays here with the source.
     */
    @SuppressWarnings("unchecked")
    void collectApprovalPolicies(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT p.target_type, p.target_id, p.enabled, p.note, d.uuid, d.name, coalesce(d.local_only, false), "
                            + "ds.name FROM approval_policy p "
                            + "LEFT JOIN datasources d ON d.id = p.target_id AND p.target_type IN ('KV_WRITE', 'SCHEMA_APPLY') "
                            + "LEFT JOIN datasets ds ON ds.id = p.target_id AND p.target_type = 'DATASET_WRITE'")
                    .getResultList()) {
                String type = String.valueOf(z[0]);
                Map<String, Object> o = new TreeMap<>();
                o.put("targetType", type);
                o.put("enabled", z[2]);
                o.put("note", z[3]);
                String key;
                if (z[1] == null) {
                    key = "ALL";
                } else if ("DATASET_WRITE".equals(type)) {
                    if (z[7] == null) continue;                 // target gone: nothing to carry
                    o.put("targetName", z[7]);
                    key = String.valueOf(z[7]);
                } else {
                    if (z[4] == null || Boolean.TRUE.equals(z[6])) continue;  // unknown or local-only source
                    o.put("targetUuid", z[4]);
                    o.put("targetName", z[5]);
                    key = String.valueOf(z[5]);
                }
                files.put("approval-policies/" + fileName(type + "__" + key) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("approval-policies");
            logger.warn("Approval policies not exported: {}", e.getMessage());
        }
    }

    /**
     * Tenants, roles and groups. Those belong to it even though at first sight they look like operational data: page
     * permissions and visibility conditions point exactly at them.
     */
    @SuppressWarnings("unchecked")
    void collectPermissionModel(Map<String, String> files, Set<String> failed) {
        try {
            // Properties and aliases travel WITH their tenant - the tenant file is the unit, as the list file is for
            // its entries. Without them a tenant arrived as a bare name: no currencies, no countries, no alias keys,
            // and every page that reads them showed nothing.
            Map<String, Map<String, Object>> props = new HashMap<>();
            for (Object[] v : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT t.name, p.property_key, v.property_value FROM tenant_property_values v "
                            + "JOIN tenants t ON t.id = v.tenant_id "
                            + "JOIN tenant_properties p ON p.id = v.property_id").getResultList()) {
                props.computeIfAbsent(String.valueOf(v[0]), k -> new TreeMap<>()).put(String.valueOf(v[1]), v[2]);
            }
            Map<String, Map<String, Map<String, Object>>> aliases = new HashMap<>();
            for (Object[] a : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT t.name, a.alias_key, p.property_key, v.property_value FROM tenant_aliases a "
                            + "JOIN tenants t ON t.id = a.tenant_id "
                            + "LEFT JOIN tenant_alias_property_values v ON v.alias_id = a.id "
                            + "LEFT JOIN tenant_properties p ON p.id = v.property_id").getResultList()) {
                Map<String, Object> aliasValues = aliases.computeIfAbsent(String.valueOf(a[0]), k -> new TreeMap<>())
                        .computeIfAbsent(String.valueOf(a[1]), k -> new TreeMap<>());
                if (a[2] != null) aliasValues.put(String.valueOf(a[2]), a[3]);
            }
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT t.name, p.name, t.external_key "
                            + "FROM tenants t LEFT JOIN tenants p ON p.id = t.parent_id")
                    .getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("name", z[0]);
                o.put("parentName", z[1]);
                o.put("externalKey", z[2]);
                o.put("properties", props.getOrDefault(String.valueOf(z[0]), new TreeMap<>()));
                List<Map<String, Object>> own = new ArrayList<>();
                aliases.getOrDefault(String.valueOf(z[0]), new TreeMap<>()).entrySet().stream()
                        .sorted(Map.Entry.comparingByKey())
                        .forEach(e -> {
                            Map<String, Object> alias = new TreeMap<>();
                            alias.put("aliasKey", e.getKey());
                            alias.put("properties", e.getValue());
                            own.add(alias);
                        });
                o.put("aliases", own);
                files.put("tenants/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("tenants");
            logger.warn("Tenants not exported: {}", e.getMessage());
        }
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT property_key, name, display_order, required, type, cardinality "
                            + "FROM tenant_properties WHERE property_key IS NOT NULL").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("propertyKey", z[0]);
                o.put("name", z[1]);
                o.put("displayOrder", z[2]);
                o.put("required", z[3]);
                o.put("type", z[4]);
                o.put("cardinality", z[5]);
                files.put("tenant-properties/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("tenant-properties");
            logger.warn("Tenant properties not exported: {}", e.getMessage());
        }
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT role_name, description, technical FROM app_roles").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("roleName", z[0]);
                o.put("description", z[1]);
                // Travels along: without the marker the role stands in the target's selection list without its
                // warning - and the marker is meant precisely to prevent it being assigned by accident.
                o.put("technical", Boolean.TRUE.equals(z[2]));
                files.put("roles/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("roles");
            logger.warn("Roles not exported: {}", e.getMessage());
        }
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT g.name, g.description, g.row_level_security, g.sso_role, r.role_name, t.name "
                            + "FROM app_groups g LEFT JOIN app_roles r ON r.id = g.role_id "
                            + "LEFT JOIN tenants t ON t.id = g.tenant_id").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("name", z[0]);
                o.put("description", z[1]);
                o.put("rowLevelSecurity", z[2]);
                o.put("ssoRole", z[3]);
                o.put("roleName", z[4]);
                o.put("tenantName", z[5]);
                files.put("groups/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("groups");
            logger.warn("Groups not exported: {}", e.getMessage());
        }
    }
}
