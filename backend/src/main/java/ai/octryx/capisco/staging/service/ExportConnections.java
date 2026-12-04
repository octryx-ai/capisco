package ai.octryx.capisco.staging.service;

import java.util.*;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import static ai.octryx.capisco.staging.service.ExportKinds.*;

/** Exports data sources, service connections, variables and schema models without secrets. */
final class ExportConnections {

    private static final Logger logger = LoggerFactory.getLogger(StagingExportService.class);

    private final ExportDb db;

    ExportConnections(ExportDb db) {
        this.db = db;
    }

    /**
     * Data sources and service connections. Here the rule applies that makes the synchronisation possible in the
     * first place: literal values stay at home, references travel.
     */
    @SuppressWarnings("unchecked")
    void collectDataSources(Map<String, String> files, Set<String> failed) {
        String[] fields = {"name", "sourceType", "driverClass", "connectionUrl", "host", "port",
                "database", "schema", "username", "useCustomUrl", "connectionMode", "baseUrl",
                "externalDatabaseName", "authType", "externalApiCategory",
                "tenantColumn", "tenantKeyKind", "tenantKeyProperty", "userColumn", "uuid", "tokenFile",
                "impersonateUser"};
        // tokenFile: a path of this machine stays here; ${TRINO_TOKEN_FILE} travels.
        Set<String> onlyAsReference = Set.of("connectionUrl", "host", "port", "database",
                "username", "baseUrl", "tokenFile");
        try {
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT name, source_type, driver_class, connection_url, host, port, database, "
                            + "schema, username, use_custom_url, connection_mode, base_url, "
                            + "external_database_name, auth_type, external_api_category, "
                            // In the order of the field names above - the row is read by position.
                            + "tenant_column, tenant_key_kind, tenant_key_property, user_column, "
                            + "uuid, token_file, "
                            + "coalesce(impersonate_user, false) "
                            // "Local only" never leaves this installation - and with mirror on, the environments drop
                            // it.
                            + "FROM datasources WHERE NOT coalesce(local_only, false)").getResultList();
            for (Object[] z : rows) {
                Map<String, Object> object = withoutLiterals(z, fields, onlyAsReference);
                // The switch "use the URL" belongs to the URL: a literal URL stays at home, so does the switch
                // (StagingImportService.travels).
                if (!object.containsKey("connectionUrl")) {
                    object.remove("useCustomUrl");
                }
                // Empty is the default mode - written as such, so that an environment that stored the default
                // explicitly is not "changed".
                Object mode = object.get("connectionMode");
                if (mode == null || String.valueOf(mode).isBlank()) {
                    object.put("connectionMode", StagingImportDecoding.DEFAULT_CONNECTION_MODE);
                }
                files.put("datasources/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(object));
            }
        } catch (Exception e) {
            failed.add("datasources");
            logger.warn("Data sources not exported: {}", e.getMessage());
        }

        String[] dsFields = {"uuid", "name", "description", "baseUrl", "authMode", "headerName",
                "username", "timeoutMs", "active"};
        try {
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT uuid, name, description, base_url, auth_mode, header_name, username, "
                            + "timeout_ms, active FROM service_connection").getResultList();
            for (Object[] z : rows) {
                files.put("service-connections/" + fileName(z[1]) + ".json",
                        MAPPER.writeValueAsString(
                                withoutLiterals(z, dsFields, Set.of("baseUrl", "username"))));
            }
        } catch (Exception e) {
            failed.add("service-connections");
            logger.warn("Service connections not exported: {}", e.getMessage());
        }
    }

    /** Builds the object and leaves out what stands here literally. */
    Map<String, Object> withoutLiterals(Object[] row, String[] fields,
                                                Set<String> onlyAsReference) {
        Map<String, Object> object = new TreeMap<>();
        List<String> pending = new ArrayList<>();
        for (int i = 0; i < fields.length; i++) {
            Object w = row[i];
            if (onlyAsReference.contains(fields[i]) && !isReference(w)) {
                if (w != null && !String.valueOf(w).isBlank()) pending.add(fields[i]);
                continue;
            }
            object.put(fields[i], w);
        }
        object.put("_secretsTravel", false);
        if (!pending.isEmpty()) object.put("_needsValueHere", pending);
        return object;
    }

    /** Does the value contain a ${...}? Then it is a reference, not a value. */
    boolean isReference(Object value) {
        return value != null && String.valueOf(value).contains("${");
    }

    /** The REGISTRATION of the environment variables - name, purpose, secret yes/no. Never the value. */
    @SuppressWarnings("unchecked")
    void collectVariables(Map<String, String> files, Set<String> failed) {
        try {
            for (Object[] z : (List<Object[]>) db.em().createNativeQuery(
                    "SELECT name, description, secret FROM environment_variable").getResultList()) {
                Map<String, Object> o = new TreeMap<>();
                o.put("name", z[0]);
                o.put("description", z[1]);
                o.put("secret", z[2]);
                o.put("_valueTravels", false);
                files.put("environment/" + fileName(z[0]) + ".json", MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("environment");
            logger.warn("Variables not exported: {}", e.getMessage());
        }
    }

    /** The wanted state of a schema. Never a plan, and never a run. */
    @SuppressWarnings("unchecked")
    void collectSchemaModels(Map<String, String> files, Set<String> failed) {
        try {
            List<Object[]> rows = db.em().createNativeQuery(
                    "SELECT m.uuid, m.name, m.description, m.schema_name, m.content_hash, "
                            + "m.objects::text, d.name AS datasource_name "
                            + "FROM schema_model m "
                            + "LEFT JOIN datasources d ON d.id = m.datasource_id "
                            + "WHERE NOT coalesce(d.local_only, false) "
                            + "ORDER BY m.name").getResultList();
            for (Object[] z : rows) {
                Map<String, Object> o = new TreeMap<>();
                o.put("uuid", z[0]);
                o.put("name", z[1]);
                o.put("description", z[2]);
                o.put("schemaName", z[3]);
                o.put("contentHash", z[4]);
                // Parsed rather than passed as a string: the file is meant to be readable in a review, and a schema
                // description quoted into one long line is the opposite of that.
                o.put("objects", MAPPER.readValue(String.valueOf(z[5]), List.class));
                o.put("datasourceName", z[6]);
                files.put("schema-models/" + fileName(z[1]) + ".json",
                        MAPPER.writeValueAsString(o));
            }
        } catch (Exception e) {
            failed.add("schema-models");
            logger.warn("Schema models not exported: {}", e.getMessage());
        }
    }
}
