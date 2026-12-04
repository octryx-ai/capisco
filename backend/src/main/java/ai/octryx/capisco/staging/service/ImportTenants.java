package ai.octryx.capisco.staging.service;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import com.fasterxml.jackson.databind.JsonNode;
import java.util.*;

import static ai.octryx.capisco.staging.service.StagingImportDecoding.*;
import static ai.octryx.capisco.staging.service.ImportKinds.*;

/** Imports tenants, tenant properties, roles and groups and compares a tenant's extras. */
final class ImportTenants {

    private static final Logger logger = LoggerFactory.getLogger(StagingImportService.class);

    private final ImportDb db;
    private final ImportFieldComparison fields;
    private final ImportRun run;

    ImportTenants(ImportDb db, ImportFieldComparison fields, ImportRun run) {
        this.db = db;
        this.fields = fields;
        this.run = run;
    }

    /** A tenant in the file against the local one - keys and parent. */
    List<String> compareTenantFields(Long id, JsonNode content) {
        List<String> differing = fields.compareColumns("tenants", id, content, COLUMNS_TENANT);
        if (content.has("parentName")) {
            String nameThere = text(content, "parentName");
            Long remote = db.idToName("tenants", nameThere);
            Long local = db.number("SELECT parent_id FROM tenants WHERE id = :w", id);
            // A parent that does not exist here yet is NOT a difference worth reporting as long as it still comes
            // into existence in the same run - it is reported all the same, so that the preview does not lie.
            if (!Objects.equals(local, remote)) {
                differing.add("parentName: -> " + shorten(nameThere)
                        + (nameThere != null && remote == null ? " (not found here)" : ""));
            }
        }
        // Older exports carry neither field - then the values here stay as they are, and nothing is reported about
        // them.
        if (content.has("properties")) {
            Map<String, String> remote = stringMap(content.get("properties"));
            Map<String, String> local = tenantPropertiesHere(id);
            if (!remote.equals(local)) differing.add("properties: " + mapDelta(local, remote));
        }
        if (content.has("aliases")) {
            Map<String, Map<String, String>> remote = aliasesInFile(content);
            Map<String, Map<String, String>> local = aliasesHere(id);
            if (!remote.equals(local)) {
                Set<String> added = new TreeSet<>(remote.keySet()); added.removeAll(local.keySet());
                Set<String> gone = new TreeSet<>(local.keySet()); gone.removeAll(remote.keySet());
                long changedCount = remote.keySet().stream()
                        .filter(k -> local.containsKey(k) && !local.get(k).equals(remote.get(k))).count();
                differing.add("aliases: +" + added.size() + " -" + gone.size() + " ~" + changedCount);
            }
        }
        return differing;
    }

    @SuppressWarnings("unchecked")
    Map<String, String> tenantPropertiesHere(Long tenantId) {
        Map<String, String> out = new TreeMap<>();
        for (Object[] r : (List<Object[]>) db.em().createNativeQuery(
                "SELECT p.property_key, v.property_value FROM tenant_property_values v "
                        + "JOIN tenant_properties p ON p.id = v.property_id WHERE v.tenant_id = :t")
                .setParameter("t", tenantId).getResultList()) {
            out.put(String.valueOf(r[0]), r[1] == null ? null : String.valueOf(r[1]));
        }
        return out;
    }

    @SuppressWarnings("unchecked")
    Map<String, Map<String, String>> aliasesHere(Long tenantId) {
        Map<String, Map<String, String>> out = new TreeMap<>();
        for (Object[] r : (List<Object[]>) db.em().createNativeQuery(
                "SELECT a.alias_key, p.property_key, v.property_value FROM tenant_aliases a "
                        + "LEFT JOIN tenant_alias_property_values v ON v.alias_id = a.id "
                        + "LEFT JOIN tenant_properties p ON p.id = v.property_id WHERE a.tenant_id = :t")
                .setParameter("t", tenantId).getResultList()) {
            Map<String, String> aliasValues = out.computeIfAbsent(String.valueOf(r[0]), k -> new TreeMap<>());
            if (r[1] != null) aliasValues.put(String.valueOf(r[1]), r[2] == null ? null : String.valueOf(r[2]));
        }
        return out;
    }

    /**
     * The tenant's property values and aliases as the file states them. Replaced as a whole: the file is the unit, as
     * a list file is for its entries.
     */
    void writeTenantExtras(Long tenantId, JsonNode content) {
        Map<String, Long> propertyIds = new HashMap<>();
        for (Object[] r : (List<Object[]>) db.em().createNativeQuery(
                "SELECT property_key, id FROM tenant_properties").getResultList()) {
            propertyIds.put(String.valueOf(r[0]), ((Number) r[1]).longValue());
        }
        if (content.has("properties")) {
            db.em().createNativeQuery("DELETE FROM tenant_property_values WHERE tenant_id = :t")
                    .setParameter("t", tenantId).executeUpdate();
            for (var e : stringMap(content.get("properties")).entrySet()) {
                Long pid = propertyIds.get(e.getKey());
                if (pid == null) {
                    logger.warn("Tenant property '{}' is not defined here - value skipped", e.getKey());
                    continue;
                }
                db.em().createNativeQuery("INSERT INTO tenant_property_values "
                                + "(tenant_id, property_id, property_value) VALUES (:t, :p, :v)")
                        .setParameter("t", tenantId).setParameter("p", pid).setParameter("v", e.getValue())
                        .executeUpdate();
            }
        }
        if (content.has("aliases")) {
            Map<String, Map<String, String>> remote = aliasesInFile(content);
            // Aliases this tenant no longer has.
            for (Object idObj : db.em().createNativeQuery(
                    "SELECT id FROM tenant_aliases WHERE tenant_id = :t AND alias_key <> ALL (CAST(:k AS varchar[]))")
                    .setParameter("t", tenantId).setParameter("k", remote.keySet().toArray(new String[0]))
                    .getResultList()) {
                Long aid = ((Number) idObj).longValue();
                db.em().createNativeQuery("DELETE FROM tenant_alias_property_values WHERE alias_id = :a")
                        .setParameter("a", aid).executeUpdate();
                db.em().createNativeQuery("DELETE FROM tenant_aliases WHERE id = :a")
                        .setParameter("a", aid).executeUpdate();
            }
            for (var a : remote.entrySet()) {
                // alias_key is unique across tenants: an alias that moved to this tenant at the origin moves here
                // too.
                Long aid = db.firstId("SELECT id FROM tenant_aliases WHERE alias_key = :w", a.getKey());
                if (aid == null) {
                    db.em().createNativeQuery("INSERT INTO tenant_aliases (alias_key, tenant_id) VALUES (:k, :t)")
                            .setParameter("k", a.getKey()).setParameter("t", tenantId).executeUpdate();
                    aid = db.firstId("SELECT id FROM tenant_aliases WHERE alias_key = :w", a.getKey());
                } else {
                    db.em().createNativeQuery("UPDATE tenant_aliases SET tenant_id = :t WHERE id = :a")
                            .setParameter("t", tenantId).setParameter("a", aid).executeUpdate();
                }
                db.em().createNativeQuery("DELETE FROM tenant_alias_property_values WHERE alias_id = :a")
                        .setParameter("a", aid).executeUpdate();
                for (var v : a.getValue().entrySet()) {
                    Long pid = propertyIds.get(v.getKey());
                    if (pid == null) continue;
                    db.em().createNativeQuery("INSERT INTO tenant_alias_property_values "
                                    + "(alias_id, property_id, property_value) VALUES (:a, :p, :v)")
                            .setParameter("a", aid).setParameter("p", pid).setParameter("v", v.getValue())
                            .executeUpdate();
                }
            }
        }
    }

    /** A tenant property definition, matched by its key. */
    String tenantProperty(JsonNode content) {
        String key = text(content, "propertyKey");
        if (key == null) return "skipped";
        Long id = db.firstId("SELECT id FROM tenant_properties WHERE property_key = :w", key);
        if (id == null) {
            db.em().createNativeQuery("INSERT INTO tenant_properties "
                            + "(property_key, name, display_order, required, type, cardinality) "
                            + "VALUES (:k, :n, :o, :r, :t, :c)")
                    .setParameter("k", key).setParameter("n", text(content, "name"))
                    .setParameter("o", numberOrNull(content, "displayOrder") == null ? 0
                            : numberOrNull(content, "displayOrder").intValue())
                    .setParameter("r", flag(content, "required", false))
                    .setParameter("t", text(content, "type"))
                    .setParameter("c", text(content, "cardinality"))
                    .executeUpdate();
            return "created";
        }
        if (fields.compareColumns("tenant_properties", id, content, COLUMNS_TENANT_PROPERTY).isEmpty()) {
            return "unchanged";
        }
        db.em().createNativeQuery("UPDATE tenant_properties SET name = :n, display_order = :o, "
                        + "required = :r, type = :t, cardinality = :c WHERE id = :id")
                .setParameter("n", text(content, "name"))
                .setParameter("o", numberOrNull(content, "displayOrder") == null ? 0
                        : numberOrNull(content, "displayOrder").intValue())
                .setParameter("r", flag(content, "required", false))
                .setParameter("t", text(content, "type"))
                .setParameter("c", text(content, "cardinality"))
                .setParameter("id", id).executeUpdate();
        return "changed";
    }

    /** Tenant. The parent is resolved over the NAME - the numeric id differs per environment. */
    String tenant(JsonNode content) {
        String name = text(content, "name");
        if (name == null) return "skipped";
        String parentName = text(content, "parentName");
        Long parentRow = db.idToName("tenants", parentName);
        Long id = db.idToName("tenants", name);

        if (id == null) {
            db.em().createNativeQuery("INSERT INTO tenants "
                            + "(name, parent_id, external_key) "
                            + "VALUES (:n, :p, :e)")
                    .setParameter("n", name).setParameter("p", parentRow)
                    .setParameter("e", text(content, "externalKey"))
                    .executeUpdate();
            Long newId = db.idToName("tenants", name);
            if (parentRow == null && parentName != null && newId != null) {
                run.pendingReferences.add(new Pending("tenants", newId, TENANT_PARENT, parentName));
            }
            if (newId != null) writeTenantExtras(newId, content);
            return "created";
        }

        if (compareTenantFields(id, content).isEmpty()) return "unchanged";
        db.em().createNativeQuery("UPDATE tenants SET external_key = :e WHERE id = :id")
                .setParameter("e", text(content, "externalKey"))
                .setParameter("id", id).executeUpdate();
        // Only set the parent when it is resolvable here or the file explicitly names none. Otherwise hang it into
        // the second pass - a "not found" must not flatten an existing tree.
        if (parentName == null || parentRow != null) {
            db.em().createNativeQuery("UPDATE tenants SET parent_id = :p WHERE id = :id")
                    .setParameter("p", parentRow).setParameter("id", id).executeUpdate();
        } else {
            run.pendingReferences.add(new Pending("tenants", id, TENANT_PARENT, parentName));
        }
        writeTenantExtras(id, content);
        return "changed";
    }

    String role(JsonNode content) {
        String name = text(content, "roleName");
        if (name == null) return "skipped";
        boolean technical = flag(content, "technical", false);
        if (db.count("app_roles", "role_name", name) == 0) {
            db.em().createNativeQuery(
                    "INSERT INTO app_roles (role_name, description, technical) VALUES (:n, :b, :t)")
                    .setParameter("n", name).setParameter("b", text(content, "description"))
                    .setParameter("t", technical).executeUpdate();
            return "created";
        }
        // An existing role otherwise stays unchanged - but the marker is caught up when it stands in the source and
        // is missing in the target. A technical role that stands unmarked in the target's selection list is exactly
        // the case the marker is supposed to prevent.
        if (technical) {
            db.em().createNativeQuery(
                    "UPDATE app_roles SET technical = TRUE"
                    + " WHERE role_name = :n AND technical IS NOT TRUE")
                    .setParameter("n", name).executeUpdate();
        }
        return "unchanged";
    }

    /**
     * Group including its references to role and tenant - both over the name. Exactly here the order pays off:
     * tenants and roles come first, otherwise the references would point into the void.
     */
    String group(JsonNode content) {
        String name = text(content, "name");
        if (name == null) return "skipped";
        Long role = db.firstId("SELECT id FROM app_roles WHERE role_name = :w", text(content, "roleName"));
        Long tenant = db.idToName("tenants", text(content, "tenantName"));
        if (db.count("app_groups", "name", name) == 0) {
            db.em().createNativeQuery(
                    "INSERT INTO app_groups (name, description, row_level_security, sso_role, role_id, tenant_id) "
                            + "VALUES (:n, :b, :r, :s, :ro, :t)")
                    .setParameter("n", name)
                    .setParameter("b", text(content, "description"))
                    .setParameter("r", text(content, "rowLevelSecurity"))
                    .setParameter("s", text(content, "ssoRole"))
                    .setParameter("ro", role)
                    .setParameter("t", tenant)
                    .executeUpdate();
            return "created";
        }
        return "unchanged";
    }
}
